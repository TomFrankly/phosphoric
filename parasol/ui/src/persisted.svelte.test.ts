import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { persisted } from './persisted.svelte'

afterEach(() => localStorage.clear())
const stored = (key: string) => {
	const raw = localStorage.getItem(key)
	return raw === null ? null : JSON.parse(raw)
}

describe('persisted', () => {
	it('saves the whole value by default, as before', () => {
		const p = persisted('t:all', { a: 1, b: 2 })
		flushSync()
		expect(stored('t:all')).toEqual({ a: 1, b: 2 })
		p.current.a = 5
		flushSync()
		expect(stored('t:all')).toEqual({ a: 5, b: 2 })
		p.dispose()
	})

	it('tells onerror when a save throws, and is silent without it', () => {
		const full = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
		const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw full
		})
		try {
			const onerror = vi.fn()
			const told = persisted('t:full', { text: '' }, { onerror })
			const quiet = persisted('t:quiet', { text: '' })
			flushSync()
			expect(onerror).toHaveBeenCalledWith(full)
			told.current.text = 'A long note'
			quiet.current.text = 'A long note'
			expect(() => flushSync()).not.toThrow()
			expect(onerror).toHaveBeenCalledTimes(2)
			told.dispose()
			quiet.dispose()
		} finally {
			setItem.mockRestore()
		}
	})

	it('takes a validator as the third argument, as before', () => {
		localStorage.setItem('t:valid', JSON.stringify({ a: 'no' }))
		const p = persisted('t:valid', { a: 1 }, (v) => typeof (v as { a: unknown }).a === 'number')
		expect(p.current.a).toBe(1)
		p.dispose()
	})

	it('saves until disposed', () => {
		const p = persisted('t:module', { a: 1 })
		p.current.a = 2
		flushSync()
		expect(stored('t:module')).toEqual({ a: 2 })
		p.dispose()
		p.current.a = 3
		flushSync()
		expect(stored('t:module')).toEqual({ a: 2 })
	})
})

// Only what was changed is saved, so a later default reaches everyone who never picked one.
describe("persisted store: 'changes'", () => {
	it('saves only the keys that differ from the default, and nothing when none do', () => {
		const p = persisted('t:ch', { theme: 'light', size: 14 }, { store: 'changes' })
		flushSync()
		expect(stored('t:ch')).toBeNull()
		p.current.size = 16
		flushSync()
		expect(stored('t:ch')).toEqual({ size: 16 })
		p.current.size = 14
		flushSync()
		expect(stored('t:ch')).toBeNull()
		p.dispose()
	})

	it('a new default reaches someone who never changed it', () => {
		const one = persisted('t:def', { theme: 'light', size: 14 }, { store: 'changes' })
		one.current.size = 16
		flushSync()
		one.dispose()
		const two = persisted('t:def', { theme: 'dark', size: 14 }, { store: 'changes' })
		expect(two.current).toEqual({ theme: 'dark', size: 16 })
		two.dispose()
	})

	it('reads a value an earlier version saved whole, and slims it on the next save, keeping keys it does not know', () => {
		localStorage.setItem('t:old', JSON.stringify({ theme: 'light', size: 18, later: true }))
		const p = persisted('t:old', { theme: 'light', size: 14 }, { store: 'changes' })
		expect(p.current).toEqual({ theme: 'light', size: 18, later: true })
		p.current.theme = 'dark'
		flushSync()
		expect(stored('t:old')).toEqual({ theme: 'dark', size: 18, later: true })
		p.dispose()
	})

	it('works for a value that is not an object', () => {
		const p = persisted('t:n', 3, { store: 'changes' })
		p.current = 4
		flushSync()
		expect(stored('t:n')).toBe(4)
		p.current = 3
		flushSync()
		expect(stored('t:n')).toBeNull()
		p.dispose()
	})

	it('leaves the default it was given as it was', () => {
		const initial = { a: 1 }
		const p = persisted('t:keep', initial, { store: 'changes' })
		p.current.a = 9
		flushSync()
		expect(initial.a).toBe(1)
		p.dispose()
	})
})

// A change in another tab shows here (the storage event).
describe('persisted sync', () => {
	const fromOtherTab = (key: string, value: unknown) => {
		const newValue = value === null ? null : JSON.stringify(value)
		if (newValue === null) localStorage.removeItem(key)
		else localStorage.setItem(key, newValue)
		window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }))
		flushSync()
	}

	it('takes a change made in another tab', () => {
		const p = persisted('t:sync', { theme: 'light', size: 14 }, { store: 'changes', sync: true })
		fromOtherTab('t:sync', { theme: 'dark' })
		expect(p.current).toEqual({ theme: 'dark', size: 14 })
		// And doesn't write it back.
		expect(stored('t:sync')).toEqual({ theme: 'dark' })
		fromOtherTab('t:sync', null)
		expect(p.current).toEqual({ theme: 'light', size: 14 })
		p.dispose()
	})

	it('without sync, another tab changes nothing here', () => {
		const p = persisted('t:nosync', { theme: 'light' })
		fromOtherTab('t:nosync', { theme: 'dark' })
		expect(p.current.theme).toBe('light')
		p.dispose()
	})

	it('lets go of a value nobody holds (the window holds it only weakly)', async () => {
		const v8 = await import('node:v8')
		const vm = await import('node:vm')
		v8.setFlagsFromString('--expose-gc')
		const gc = vm.runInNewContext('gc') as () => void
		const refs: WeakRef<object>[] = []
		for (let i = 0; i < 20; i++) refs.push(new WeakRef(persisted('t:weak' + i, { a: i }, { sync: true }).current))
		flushSync()
		for (let i = 0; i < 4; i++) {
			await new Promise((r) => setTimeout(r, 0))
			gc()
		}
		expect(refs.filter((r) => r.deref()).length).toBeLessThan(3)
	})

	it('stops listening once disposed', () => {
		const p = persisted('t:gone', { theme: 'light' }, { sync: true })
		p.dispose()
		fromOtherTab('t:gone', { theme: 'dark' })
		expect(p.current.theme).toBe('light')
	})
})
