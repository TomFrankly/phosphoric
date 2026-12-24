// SyncTracker and SyncStatus: one status for whether changes are saved,
// with a queue while offline, marks per value, and a failure that keeps the value with Retry and Revert.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { SAVED_MARK_MS, SyncTracker, SYNC_TOAST } from './sync.svelte'
import { Toaster } from './components/toast/toast-store.svelte'
import SyncStatus from './desktop/SyncStatus.svelte'

afterEach(cleanup)

/** A save that waits until the test settles it. */
function deferred() {
	let resolve!: () => void
	let reject!: (e: unknown) => void
	const promise = new Promise<void>((res, rej) => ((resolve = res), (reject = rej)))
	return { promise, resolve, reject }
}

const settle = async () => {
	for (let i = 0; i < 4; i++) await tick()
	flushSync()
}

describe('SyncTracker', () => {
	it('goes Saving… then Saved, and marks the value pending until it saves', async () => {
		const sync = new SyncTracker({ online: () => true, now: () => 1000 })
		expect(sync.state).toBe('idle')
		const d = deferred()
		const done = sync.run({ keys: ['a'], save: () => d.promise })
		expect(sync.state).toBe('saving')
		expect(sync.mark('a')).toBe('pending')
		d.resolve()
		expect(await done).toBe(true)
		expect(sync.state).toBe('saved')
		expect(sync.savedAt).toBe(1000)
		expect(sync.mark('a')).toBe('saved')
		sync.destroy()
	})

	it('ticks a saved value for a moment, then drops the mark; a later save of it keeps its own tick', async () => {
		vi.useFakeTimers()
		try {
			const sync = new SyncTracker({ online: () => true })
			await sync.run({ keys: ['a', 'b'], save: async () => {} })
			expect(sync.mark('a')).toBe('saved')
			vi.advanceTimersByTime(SAVED_MARK_MS - 500)
			await sync.run({ keys: ['a'], save: async () => {} })
			vi.advanceTimersByTime(500)
			expect(sync.mark('b')).toBeUndefined()
			expect(sync.mark('a')).toBe('saved')
			vi.advanceTimersByTime(SAVED_MARK_MS)
			expect(sync.mark('a')).toBeUndefined()
			sync.destroy()
		} finally {
			vi.useRealTimers()
		}
	})

	it('keeps a failed value marked, toasts Retry and Revert, and Revert puts the old value back', async () => {
		const toaster = new Toaster()
		const sync = new SyncTracker({ online: () => true, toaster })
		const revert = vi.fn()
		expect(await sync.run({ label: 'Priority', keys: ['a'], save: () => Promise.reject(new Error('Server said no')), revert })).toBe(false)
		expect(sync.state).toBe('failed')
		expect(sync.mark('a')).toBe('failed')
		const toast = toaster.active.find((t) => t.id === SYNC_TOAST)!
		expect(toast.title).toBe('Couldn’t save Priority')
		expect(toast.description).toBe('Server said no')
		expect([toast.action?.label, ...(toast.actions ?? []).map((a) => a.label)]).toEqual(['Retry', 'Revert'])
		toast.actions![0].onClick()
		expect(revert).toHaveBeenCalledOnce()
		expect(sync.mark('a')).toBeUndefined()
		expect(sync.state).toBe('idle')
		expect(toaster.active.some((t) => t.id === SYNC_TOAST)).toBe(false)
		sync.destroy()
	})

	it('Retry sends a failed save again', async () => {
		const sync = new SyncTracker({ online: () => true })
		let fail = true
		const save = vi.fn(async () => {
			if (fail) throw new Error('nope')
		})
		await sync.run({ keys: ['a'], save })
		expect(sync.failed).toBe(1)
		fail = false
		sync.retry()
		await settle()
		expect(save).toHaveBeenCalledTimes(2)
		expect(sync.state).toBe('saved')
		sync.destroy()
	})

	it('queues saves while offline and sends them when back online', async () => {
		let online = $state(false)
		const sync = new SyncTracker({ online: () => online })
		const save = vi.fn(async () => {})
		void sync.run({ keys: ['a'], save })
		void sync.run({ keys: ['b'], save })
		expect(save).not.toHaveBeenCalled()
		expect(sync.state).toBe('offline')
		expect(sync.queued).toBe(2)
		expect(sync.mark('b')).toBe('pending')
		online = true
		await settle()
		expect(save).toHaveBeenCalledTimes(2)
		expect(sync.queued).toBe(0)
		expect(sync.state).toBe('saved')
		sync.destroy()
	})

	it('puts a save that fails while offline back in the queue instead of failing it', async () => {
		let online = true
		const sync = new SyncTracker({ online: () => online })
		await sync.run({
			keys: ['a'],
			save: async () => {
				online = false
				throw new TypeError('Failed to fetch')
			},
		})
		expect(sync.failed).toBe(0)
		expect(sync.queued).toBe(1)
		sync.destroy()
	})

	describe('group', () => {
		/** A document's saves: each sends whatever is waiting; `fail` makes the next one fail. */
		function documentSaves() {
			let inFlight = 0
			const most = { value: 0 }
			let fail = false
			const save = vi.fn(async () => {
				inFlight++
				most.value = Math.max(most.value, inFlight)
				await tick()
				inFlight--
				if (fail) {
					fail = false
					throw new Error('Network blip')
				}
			})
			return { save, most, failNext: () => (fail = true) }
		}

		it('without a group, a failure stays after a later save went through (the bug)', async () => {
			const sync = new SyncTracker({ online: () => true })
			const doc = documentSaves()
			doc.failNext()
			await sync.run({ label: 'Page', save: doc.save })
			await sync.run({ label: 'Page', save: doc.save })
			expect(sync.failed).toBe(1)
			sync.destroy()
		})

		it('a later save of the group settles the failed one: Saved, no toast', async () => {
			const toaster = new Toaster()
			const sync = new SyncTracker({ online: () => true, toaster })
			const doc = documentSaves()
			doc.failNext()
			expect(await sync.run({ label: 'Page', group: 'doc', keys: ['body'], save: doc.save })).toBe(false)
			expect(sync.state).toBe('failed')
			expect(toaster.active.some((t) => t.id === SYNC_TOAST)).toBe(true)
			expect(await sync.run({ label: 'Page', group: 'doc', keys: ['body'], save: doc.save })).toBe(true)
			expect(sync.failed).toBe(0)
			expect(sync.state).toBe('saved')
			expect(sync.mark('body')).toBe('saved')
			expect(toaster.active.some((t) => t.id === SYNC_TOAST)).toBe(false)
			sync.destroy()
		})

		it('a later save of another group leaves the failure', async () => {
			const sync = new SyncTracker({ online: () => true })
			const doc = documentSaves()
			doc.failNext()
			await sync.run({ group: 'a', save: doc.save })
			await sync.run({ group: 'b', save: doc.save })
			expect(sync.failed).toBe(1)
			sync.destroy()
		})

		it('without a group, Retry sends alongside a save already going (the bug)', async () => {
			const sync = new SyncTracker({ online: () => true })
			const doc = documentSaves()
			doc.failNext()
			await sync.run({ save: doc.save })
			const going = sync.run({ save: doc.save })
			sync.retry()
			await going
			await settle()
			expect(doc.most.value).toBe(2)
			sync.destroy()
		})

		it('Retry, back online and run send a group one at a time, and a save covers the ones waiting behind it', async () => {
			let online = $state(true)
			const sync = new SyncTracker({ online: () => online })
			const doc = documentSaves()
			doc.failNext()
			await sync.run({ group: 'doc', save: doc.save })
			expect(sync.failed).toBe(1)
			// Retry while a newer save is going: it waits its turn, and that newer save covers it.
			const going = sync.run({ group: 'doc', save: doc.save })
			sync.retry()
			expect(await going).toBe(true)
			await settle()
			expect(doc.most.value).toBe(1)
			expect(sync.failed).toBe(0)
			expect(sync.saving).toBe(0)
			// Offline, two queue; back online they go one at a time.
			online = false
			void sync.run({ group: 'doc', save: doc.save })
			void sync.run({ group: 'doc', save: doc.save })
			expect(sync.queued).toBe(2)
			online = true
			await settle()
			await settle()
			expect(doc.most.value).toBe(1)
			expect(sync.queued + sync.saving + sync.failed).toBe(0)
			expect(sync.state).toBe('saved')
			sync.destroy()
		})
	})
})

describe('SyncStatus', () => {
	it('shows nothing before the first save, then each state in plain words', async () => {
		let online = $state(true)
		const sync = new SyncTracker({ online: () => online, now: () => Date.now() })
		const { queryByTestId, getByTestId } = render(SyncStatus, { sync })
		expect(queryByTestId('sync-status')).toBeNull()

		sync.editing = true
		await settle()
		expect(getByTestId('sync-status').textContent).toContain('Editing')

		const d = deferred()
		void sync.run({ save: () => d.promise })
		await settle()
		expect(getByTestId('sync-status').dataset.state).toBe('saving')
		expect(getByTestId('sync-status').textContent).toContain('Saving…')

		d.resolve()
		await settle()
		expect(getByTestId('sync-status').textContent?.replace(/\s+/g, ' ').trim()).toBe('Saved · just now')

		online = false
		void sync.run({ save: async () => {} })
		void sync.run({ save: async () => {} })
		await settle()
		expect(getByTestId('sync-status').textContent?.replace(/\s+/g, ' ').trim()).toBe('Offline · 2 queued')
		sync.destroy()
	})

	it('offers Retry in the pill when a save failed', async () => {
		const sync = new SyncTracker({ online: () => true })
		let fail = true
		await sync.run({
			save: async () => {
				if (fail) throw new Error('nope')
			},
		})
		const { getByTestId } = render(SyncStatus, { sync })
		expect(getByTestId('sync-status').dataset.state).toBe('failed')
		expect(getByTestId('sync-status').textContent).toContain('Couldn’t save')
		fail = false
		await fireEvent.click(getByTestId('sync-retry'))
		await settle()
		expect(getByTestId('sync-status').dataset.state).toBe('saved')
		sync.destroy()
	})
})
