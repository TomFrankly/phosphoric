// saveQueue with a server that says no to one thing, and with a browser that has no room for a copy.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveQueue, SaveRefused, type Change, type SaveQueue, type SaveQueueOptions } from './unsaved.svelte'

/** The app's table, as the docs' SQLite one: a left change is written only where it's newer than the row. */
class Table {
	rows = new Map<string, { value: unknown; at: number }>()
	dead = false
	failing = false
	saves = 0
	save = async (changes: Change[], left: boolean) => {
		this.saves++
		if (this.dead) return new Promise<void>(() => {})
		if (this.failing) throw new Error('disk full')
		for (const { id, value, at } of JSON.parse(JSON.stringify(changes)) as Change[]) if (!left || at > (this.rows.get(id)?.at ?? 0)) this.rows.set(id, { value, at })
	}
	get = (id: string) => this.rows.get(id)?.value
}
const open: SaveQueue<unknown>[] = []
const queue = (table: Table, more: Partial<SaveQueueOptions<unknown>> = {}) => {
	const q = saveQueue<unknown>({ key: 'notes', save: table.save, saveAfter: 300, ...more })
	open.push(q)
	return q
}
const settle = () => vi.advanceTimersByTimeAsync(0)
/** The page goes away as a browser takes it: its events, then nothing of it runs any more. */
const close = async (q: SaveQueue<unknown>) => {
	window.dispatchEvent(new Event('pagehide'))
	q.stop()
	await settle()
}

beforeEach(() => {
	localStorage.clear()
	vi.useFakeTimers()
	vi.setSystemTime(new Date('2030-01-01T12:00:00Z'))
})
afterEach(() => {
	vi.restoreAllMocks()
	for (const q of open.splice(0)) (q.clear(), q.stop())
	vi.useRealTimers()
})

describe('saveQueue: a server that says no', () => {
	/** Refuses any save with "bad" in it, whole. */
	const picky = (table: Table) => async (changes: Change[], left: boolean) => {
		if (JSON.stringify(changes).includes('bad')) throw new SaveRefused('Not that one')
		await table.save(changes, left)
	}
	const full = () =>
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError')
		})
	const asks = () => {
		const e = new Event('beforeunload', { cancelable: true })
		window.dispatchEvent(e)
		return e.defaultPrevented
	}
	const words = (q: SaveQueue<unknown>) => q.copies.list.map((c) => [c.of, c.why, c.value])
	/** What a tab closed with the server out of reach left. */
	const leave = async (put: (q: SaveQueue<unknown>) => void) => {
		const table = new Table()
		table.dead = true
		const q = queue(table)
		await settle()
		put(q)
		await close(q)
		open.pop()
	}

	it('one refused change doesn’t take the others saved with it', async () => {
		const table = new Table()
		const q = queue(table, { save: picky(table) })
		await settle()
		for (const [id, text] of [['a', 'one'], ['b', 'bad'], ['c', 'three'], ['d', 'four'], ['e', 'five']]) q.put(id, text)
		await vi.advanceTimersByTimeAsync(300)
		expect(['a', 'c', 'd', 'e'].map(table.get)).toEqual(['one', 'three', 'four', 'five'])
		expect(words(q)).toEqual([['b', 'refused', 'bad']])
		expect([q.unsaved, asks(), String(q.error)]).toEqual([false, false, 'SaveRefused: Not that one'])
	})
	it('and what’s typed or cut off meanwhile still gets there, newest last', async () => {
		const table = new Table()
		const save = picky(table)
		const q = queue(table, {
			save: async (changes, left) => {
				await new Promise((r) => setTimeout(r, 100))
				await save(changes, left)
			},
		})
		await settle()
		q.put('a', 'one')
		q.put('b', 'bad')
		await vi.advanceTimersByTimeAsync(400)
		// Refused, and its parts are on their way.
		table.failing = true
		q.put('a', 'one more')
		await vi.advanceTimersByTimeAsync(300)
		expect(q.unsaved).toBe(true)
		table.failing = false
		await vi.advanceTimersByTimeAsync(10_000)
		expect([table.get('a'), words(q), q.unsaved]).toEqual(['one more', [['b', 'refused', 'bad']], false])
	})
	it('nor does one a closed tab left', async () => {
		await leave((q) => (q.put('a', 'one'), q.put('b', 'bad'), q.put('c', 'three')))
		const table = new Table()
		const q = queue(table, { save: picky(table) })
		await q.ready
		expect(['a', 'c'].map(table.get)).toEqual(['one', 'three'])
		expect(words(q)).toEqual([['b', 'refused', 'bad']])
		expect(Object.keys(localStorage).filter((k) => k.includes(':unsaved:'))).toEqual([])
	})
	it('a refused change is still there with storage full', async () => {
		const table = new Table()
		const q = queue(table, { save: picky(table) })
		await settle()
		const room = full()
		q.put('b', 'bad')
		await vi.advanceTimersByTimeAsync(300)
		expect([words(q), asks()]).toEqual([[['b', 'refused', 'bad']], true])
		room.mockRestore()
		await vi.advanceTimersByTimeAsync(5000)
		expect(asks()).toBe(false)
	})
	it('and what was written as the tab was hidden stays until then: a phone may end it without asking', async () => {
		const table = new Table()
		const q = queue(table, { save: picky(table) })
		await settle()
		q.put('b', 'bad')
		const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
		document.dispatchEvent(new Event('visibilitychange'))
		const room = full()
		await vi.advanceTimersByTimeAsync(300)
		hidden.mockRestore()
		expect([q.copies.unkept, JSON.stringify(localStorage)]).toEqual([true, expect.stringContaining('bad')])
		room.mockRestore()
		await vi.advanceTimersByTimeAsync(5000)
		expect(Object.keys(localStorage).filter((k) => k.includes(':unsaved:'))).toEqual([])
		expect(words(q)).toEqual([['b', 'refused', 'bad']])
	})
	it('one a closed tab left stays where it is until its copy is stored', async () => {
		await leave((q) => q.put('b', 'bad'))
		const table = new Table()
		const save = vi.fn(picky(table))
		const room = full()
		const q = queue(table, { save })
		await q.ready
		expect([words(q), asks()]).toEqual([[['b', 'refused', 'bad']], true])
		const left = () => Object.keys(localStorage).filter((k) => k.includes(':unsaved:')).length
		expect(left()).toBe(1)
		// It isn't sent again with the next change.
		q.put('a', 'one')
		await vi.advanceTimersByTimeAsync(300)
		expect([save.mock.calls.length, left(), table.get('a')]).toEqual([2, 1, 'one'])
		room.mockRestore()
		await vi.advanceTimersByTimeAsync(5000)
		expect([left(), asks(), words(q).length]).toEqual([0, false, 1])
	})
	it('and so does one typed over before it was saved', async () => {
		await leave((q) => q.put('a', 'left behind'))
		const table = new Table()
		const room = full()
		const q = queue(table)
		q.put('a', 'typed since')
		await vi.advanceTimersByTimeAsync(5000)
		expect([table.get('a'), words(q), asks()]).toEqual(['typed since', [['a', 'older', 'left behind']], true])
		room.mockRestore()
		await vi.advanceTimersByTimeAsync(5000)
		expect(Object.keys(localStorage).filter((k) => k.includes(':unsaved:'))).toEqual([])
		expect(table.get('a')).toBe('typed since')
	})
	it('and one typed over while it was on its way', async () => {
		await leave((q) => q.put('a', 'left behind'))
		const table = new Table()
		const q = queue(table, { save: async (c, left) => (await new Promise((r) => setTimeout(r, 1000)), table.save(c, left)) })
		await vi.advanceTimersByTimeAsync(500)
		q.put('a', 'typed since')
		await vi.advanceTimersByTimeAsync(5000)
		expect([table.get('a'), words(q)]).toEqual(['typed since', [['a', 'older', 'left behind']]])
	})
	it('storage that’s full keeps what’s written there already, whatever is added to it', async () => {
		const table = new Table()
		const q = queue(table, { save: async (c, left) => (await new Promise((r) => setTimeout(r, 100)), picky(table)(c, left)) })
		await settle()
		q.put('a', 'bad')
		await vi.advanceTimersByTimeAsync(300)
		q.put('b', 'typed')
		window.dispatchEvent(new Event('pagehide'))
		const room = full()
		table.failing = true
		await vi.advanceTimersByTimeAsync(1000)
		room.mockRestore()
		expect(JSON.stringify(localStorage)).toContain('typed')
	})
})
