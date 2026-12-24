// What isn't confirmed saved as the page leaves is kept in localStorage, and the next visit saves it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveQueue, type Change, type SaveQueue } from './unsaved.svelte'

/** A table as the docs' SQLite worker keeps it: a change left by an earlier visit is written only where it's newer. */
class Table {
	rows = new Map<string, { value: unknown; at: number }>()
	/** Set: a save never answers (the page closed first), and nothing is written. */
	dead = false
	save = vi.fn(async (changes: Change[], left: boolean) => {
		if (this.dead) return new Promise<void>(() => {})
		for (const { id, value, at } of changes) if (!left || at > (this.rows.get(id)?.at ?? 0)) this.rows.set(id, { value, at })
	})
	get = (id: string) => this.rows.get(id)?.value
}
const open: SaveQueue<unknown>[] = []
const queue = (table: Table, more = {}) => {
	const q = saveQueue({ key: 'notes', save: table.save, saveAfter: 60_000, ...more })
	open.push(q)
	return q
}
const leave = () => window.dispatchEvent(new Event('pagehide'))
/** The tab closes: its page listens and saves no more. */
const close = async (q: SaveQueue<unknown>) => {
	leave()
	q.stop()
	await new Promise((done) => setTimeout(done))
}
/** What's kept for the next visit (not the clock, which stays). */
const kept = () => Object.keys(localStorage).filter((k) => k !== 'notes:clock')

beforeEach(() => localStorage.clear())
afterEach(() => {
	for (const q of open.splice(0)) (q.clear(), q.stop())
	vi.restoreAllMocks()
	vi.useRealTimers()
})

describe('saveQueue', () => {
	it('saves the newest values once, a moment after the last change', async () => {
		vi.useFakeTimers()
		const table = new Table()
		const q = queue(table, { saveAfter: 300 })
		let text = 'a'
		q.put('n', () => text)
		text = 'ab'
		q.put('n', () => text)
		q.remove('gone')
		expect(q.unsaved).toBe(true)
		await vi.advanceTimersByTimeAsync(299)
		expect(table.save).not.toHaveBeenCalled()
		await vi.advanceTimersByTimeAsync(2)
		expect(table.save).toHaveBeenCalledTimes(1)
		expect(table.get('n')).toBe('ab')
		expect(table.get('gone')).toBe(null)
		expect(q.unsaved).toBe(false)
	})

	it('saves one batch at a time, and flush waits for a change made meanwhile', async () => {
		const answers: (() => void)[] = []
		const save = vi.fn(() => new Promise<void>((done) => answers.push(done)))
		const q = queue(Object.assign(new Table(), { save }))
		q.put('a', 1)
		const all = q.flush()
		await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1))
		q.put('a', 2)
		await Promise.resolve()
		expect(save).toHaveBeenCalledTimes(1)
		answers[0]()
		await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2))
		answers[1]()
		await all
		expect(q.unsaved).toBe(false)
	})

	it('keeps a change whose save failed, says so once, and tries again by itself', async () => {
		vi.useFakeTimers()
		const table = new Table()
		const onError = vi.fn()
		const q = queue(table, { onError })
		await q.ready
		table.save.mockRejectedValueOnce(new Error('busy')).mockRejectedValueOnce(new Error('busy'))
		q.put('n', 'text')
		await expect(q.flush()).rejects.toThrow('busy')
		expect(q.error).toEqual(new Error('busy'))
		await vi.advanceTimersByTimeAsync(4000)
		expect(table.get('n')).toBe('text')
		expect(q.error).toBe(null)
		expect(onError).toHaveBeenCalledTimes(1)
	})
})

describe('a page that leaves before its save is confirmed', () => {
	it('keeps what was typed for the next visit, which saves it and forgets it', async () => {
		const table = new Table()
		const first = queue(table)
		await first.ready
		table.dead = true
		first.put('n', () => ({ text: 'last words' }))
		first.remove('old')
		await close(first)
		expect(table.rows.size).toBe(0)

		table.dead = false
		const next = queue(table)
		await next.ready
		expect(table.get('n')).toEqual({ text: 'last words' })
		expect(table.rows.get('old')?.value).toBe(null)
		expect(kept()).toEqual([])
	})

	it('keeps a batch on its way too, with what changed since', async () => {
		const table = new Table()
		const q = queue(table)
		await q.ready
		table.dead = true
		q.put('a', 'sent')
		void q.flush()
		await vi.waitFor(() => expect(table.save).toHaveBeenCalled())
		q.put('b', 'waiting')
		q.put('c', 'waiting')
		q.put('a', 'newer')
		await close(q)
		table.dead = false
		await queue(table).ready
		expect([table.get('a'), table.get('b')]).toEqual(['newer', 'waiting'])
		// One change a thing, so a save can write them in any order.
		expect(table.save.mock.lastCall![0].map((c) => c.id).sort()).toEqual(['a', 'b', 'c'])
	})

	it('a hidden tab that lives on saves as usual and keeps nothing after', async () => {
		const table = new Table()
		const q = queue(table)
		await q.ready
		q.put('n', 1)
		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
		document.dispatchEvent(new Event('visibilitychange'))
		expect(kept()).toHaveLength(1)
		await vi.waitFor(() => expect(table.get('n')).toBe(1))
		await vi.waitFor(() => expect(kept()).toEqual([]))
	})

	it('never puts what was left over something newer, edits and deletes alike', async () => {
		const table = new Table()
		const one = queue(table)
		await one.ready
		table.dead = true
		one.put('n', 'older')
		one.remove('d')
		await close(one)
		table.dead = false
		// Another tab, open all along, saves both later.
		const at = Date.now() + 1000
		table.rows.set('n', { value: 'newer', at }).set('d', { value: 'written again', at })
		await queue(table).ready
		expect(table.get('n')).toBe('newer')
		expect(table.get('d')).toBe('written again')
		expect(kept()).toEqual([])
	})

	it('two tabs leaving keep an entry each', async () => {
		const table = new Table()
		const tabs = [queue(table), queue(table)]
		await Promise.all(tabs.map((t) => t.ready))
		table.dead = true
		tabs[0].put('a', 1)
		tabs[1].put('b', 2)
		for (const t of tabs) await close(t)
		table.dead = false
		await queue(table).ready
		expect([table.get('a'), table.get('b')]).toEqual([1, 2])
	})

	it('leaves it for a later visit when it can’t be saved, and new changes still save', async () => {
		const table = new Table()
		const one = queue(table)
		await one.ready
		table.dead = true
		one.put('n', 'words')
		await close(one)
		table.dead = false
		table.save.mockRejectedValueOnce(new Error('open in another tab'))
		const two = queue(table)
		await two.ready
		expect(two.error).toEqual(new Error('open in another tab'))
		two.put('m', 'more')
		await two.flush()
		expect(table.get('m')).toBe('more')
		two.stop()
		await queue(table).ready
		expect(table.get('n')).toBe('words')
	})

	it('storage full: keeps the changes that fit, drops an older copy of the rest, and closing asks first', async () => {
		const table = new Table()
		const q = queue(table)
		await q.ready
		table.dead = true
		q.put('big', 'short')
		leave()
		const real = Storage.prototype.setItem
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
			if (v.length > 1000) throw new DOMException('full', 'QuotaExceededError')
			real.call(this, k, v)
		})
		q.put('big', 'x'.repeat(5000))
		q.put('small', 'kept')
		const going = new Event('beforeunload', { cancelable: true })
		window.dispatchEvent(going)
		expect(going.defaultPrevented).toBe(true)
		await close(q)
		table.dead = false
		await queue(table).ready
		expect(table.get('small')).toBe('kept')
		expect(table.rows.has('big')).toBe(false)
	})

	it('storage blocked: nothing breaks, and closing asks only while something is unsaved', async () => {
		for (const m of ['getItem', 'setItem', 'removeItem', 'key'] as const)
			vi.spyOn(Storage.prototype, m).mockImplementation(() => {
				throw new DOMException('blocked', 'SecurityError')
			})
		const table = new Table()
		const q = queue(table)
		const asks = () => {
			const e = new Event('beforeunload', { cancelable: true })
			window.dispatchEvent(e)
			return e.defaultPrevented
		}
		expect(asks()).toBe(false)
		q.put('n', 1)
		expect(asks()).toBe(true)
		await q.flush()
		expect(table.get('n')).toBe(1)
		expect(asks()).toBe(false)
	})
})
