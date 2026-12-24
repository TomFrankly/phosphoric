// Ways `saveQueue`, `persisted` and `SyncTracker` could lose what a person wrote. Each test says what must
// survive; one that fails is a real loss.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { changeTime, keepUnsaved, saveQueue, type Change, type SaveQueue, type SaveQueueOptions } from './unsaved.svelte'
import { persisted } from './persisted.svelte'
import { SyncTracker } from './sync.svelte'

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

describe('saveQueue: what a person typed is saved', () => {
	it('while they type without pausing (a crash has no pagehide)', async () => {
		const table = new Table()
		const q = queue(table)
		await settle()
		// A key every 200 ms for two minutes.
		for (let i = 0; i < 600; i++) {
			q.put('n', `${i} keys`)
			await vi.advanceTimersByTimeAsync(200)
		}
		// The browser is killed here: only what the table has is left.
		expect(table.saves).toBeGreaterThan(0)
	})

	it('when another thing in the queue can’t be read (its value throws)', async () => {
		const table = new Table()
		const onError = vi.fn()
		const q = queue(table, { onError })
		await settle()
		const notes: { id: string; text: string }[] = [{ id: 'gone', text: 'x' }, { id: 'n', text: 'an hour of work' }]
		const text = (id: string) => notes.find((n) => n.id === id)!.text
		q.put('gone', () => text('gone'))
		notes.shift() // Deleted before the queue read it.
		q.put('n', () => text('n'))
		await vi.advanceTimersByTimeAsync(120_000)
		expect.soft(table.get('n')).toBe('an hour of work')
		expect.soft(onError, 'the app is told').toHaveBeenCalled()
	})

	it('and kept as the tab closes, when another thing in the queue can’t be read', async () => {
		const table = new Table()
		const q = queue(table)
		await settle()
		q.put('n', () => 'an hour of work')
		q.put('bad', () => {
			throw new Error('gone')
		})
		table.dead = true
		await close(q)
		const next = new Table()
		await queue(next).ready
		// The save made as the page left may have got there; if not, the next visit has it.
		expect(JSON.stringify([...table.rows, ...next.rows]) + JSON.stringify(localStorage)).toContain('an hour of work')
	})

	it('stop() in the quiet moment after typing doesn’t drop it', async () => {
		const table = new Table()
		const q = queue(table)
		await settle()
		q.put('n', 'typed, then the page was left')
		q.stop()
		await vi.advanceTimersByTimeAsync(10_000)
		await queue(table).ready
		expect(table.get('n')).toBe('typed, then the page was left')
	})

	it('a save that never answers is said, not shown as saving for ever', async () => {
		const table = new Table()
		const onError = vi.fn()
		const q = queue(table, { onError })
		await settle()
		table.dead = true
		q.put('n', 'one')
		await vi.advanceTimersByTimeAsync(400)
		q.put('n', 'two')
		await vi.advanceTimersByTimeAsync(10 * 60_000)
		expect(q.unsaved).toBe(true)
		expect(q.error ?? onError.mock.calls[0]).toBeTruthy()
	})

	it('an onError that throws doesn’t stop the retries', async () => {
		const table = new Table()
		const q = queue(table, {
			onError: () => {
				throw new Error('the toast broke')
			},
		})
		await settle()
		table.failing = true
		q.put('n', 'text')
		await vi.advanceTimersByTimeAsync(400)
		table.failing = false
		await vi.advanceTimersByTimeAsync(120_000)
		expect(table.get('n')).toBe('text')
	})
})

describe('saveQueue: what a closed tab left', () => {
	it('is saved after the clock was set back', async () => {
		const table = new Table()
		const first = queue(table)
		await settle()
		first.put('n', 'saved while the clock was an hour ahead')
		await vi.advanceTimersByTimeAsync(400)
		expect(table.get('n')).toBe('saved while the clock was an hour ahead')
		await close(first)

		// The clock is put right. (`latest` is the page's: a new visit starts it again.)
		vi.resetModules()
		vi.setSystemTime(new Date('2030-01-01T11:00:00Z'))
		const fresh = await import('./unsaved.svelte')
		const second = fresh.saveQueue<unknown>({ key: 'notes', save: table.save, saveAfter: 300 })
		await settle()
		second.put('n', 'typed after, then the tab closed')
		table.dead = true
		window.dispatchEvent(new Event('pagehide'))
		second.stop()
		await settle()
		table.dead = false
		await fresh.saveQueue<unknown>({ key: 'notes', save: table.save }).ready
		expect(table.get('n')).toBe('typed after, then the tab closed')
	})

	it('is tried again in the same visit when the first try fails', async () => {
		const table = new Table()
		const first = queue(table)
		await settle()
		table.dead = true
		first.put('n', 'last words')
		await close(first)
		table.dead = false
		table.failing = true
		const next = queue(table)
		await next.ready
		table.failing = false
		await vi.advanceTimersByTimeAsync(5 * 60_000)
		expect(table.get('n')).toBe('last words')
	})

	it('that couldn’t be saved is still said after another note saves', async () => {
		const table = new Table()
		const first = queue(table)
		await settle()
		table.dead = true
		first.put('n', 'last words')
		await close(first)
		table.dead = false
		table.failing = true
		const next = queue(table)
		await next.ready
		expect(next.error).toBeTruthy()
		table.failing = false
		next.put('other', 'x')
		await vi.advanceTimersByTimeAsync(1000)
		// Either it was saved, or the queue still says something isn't.
		expect(table.get('n') === 'last words' || !!next.error || next.unsaved).toBe(true)
	})

	it('survives an edit to the same note made over the old text', async () => {
		// Two visits: the words of the first are nowhere on screen in the second when its save failed.
		const table = new Table()
		table.rows.set('n', { value: 'old', at: 1 })
		const first = queue(table)
		await settle()
		table.dead = true
		first.put('n', 'old + a paragraph')
		await close(first)
		table.dead = false
		table.failing = true
		const next = queue(table)
		await next.ready
		table.failing = false
		const shown = table.get('n') as string // What the app reads after `ready`.
		next.put('n', shown + '!')
		await vi.advanceTimersByTimeAsync(1000)
		await close(next)
		await queue(table).ready
		expect(JSON.stringify(localStorage) + String(table.get('n'))).toContain('a paragraph')
	})

	it('when it didn’t all fit, the next visit says so', async () => {
		const table = new Table()
		const q = queue(table)
		await settle()
		table.dead = true
		const set = Storage.prototype.setItem
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
			if (v.length > 1000) throw new DOMException('full', 'QuotaExceededError')
			set.call(this, k, v)
		})
		q.put('big', 'the long page being typed '.repeat(100))
		q.put('small', 'x')
		// A phone: `pagehide` with nobody to ask.
		await close(q)
		table.dead = false
		const onError = vi.fn()
		const next = queue(table, { onError })
		await next.ready
		expect(table.get('small')).toBe('x')
		expect(onError.mock.calls.length + (next.error ? 1 : 0)).toBeGreaterThan(0)
	})

	it('two tabs: the later of two edits to one note wins, whichever closed first', async () => {
		const table = new Table()
		const a = queue(table)
		const b = queue(table)
		await settle()
		table.dead = true
		a.put('n', 'a')
		await vi.advanceTimersByTimeAsync(5)
		b.put('n', 'b, later')
		window.dispatchEvent(new Event('pagehide'))
		a.stop()
		b.stop()
		await settle()
		table.dead = false
		await queue(table).ready
		expect(table.get('n')).toBe('b, later')
	})

	it('comes back after a hidden tab was ended, with what was typed since it was last hidden', async () => {
		const table = new Table()
		const q = queue(table)
		await settle()
		table.dead = true
		const hide = () => {
			vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
			document.dispatchEvent(new Event('visibilitychange'))
			vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
		}
		q.put('n', 'one')
		hide()
		q.put('n', 'one two')
		hide()
		q.stop()
		await settle()
		table.dead = false
		await queue(table).ready
		expect(table.get('n')).toBe('one two')
	})

	it('an old copy from a hidden moment never goes over what was saved after it', async () => {
		const table = new Table()
		const q = queue(table)
		await settle()
		table.failing = true
		q.put('n', 'one')
		window.dispatchEvent(new Event('pagehide')) // bfcache, then back
		await settle()
		table.failing = false
		q.put('n', 'one two')
		await vi.advanceTimersByTimeAsync(400)
		q.stop()
		await queue(table).ready
		expect(table.get('n')).toBe('one two')
	})

	it('a deleted note isn’t brought back by an older edit, nor kept from a newer one', async () => {
		const table = new Table()
		const a = queue(table)
		const b = queue(table)
		await settle()
		table.dead = true
		a.put('n', 'edit')
		table.dead = false
		await vi.advanceTimersByTimeAsync(5)
		b.remove('n')
		await b.flush()
		table.dead = true
		await close(a)
		table.dead = false
		await queue(table).ready
		expect(table.get('n')).toBe(null)
	})

	it('odd ids and texts come back whole', async () => {
		const table = new Table()
		const q = queue(table)
		await settle()
		table.dead = true
		const odd: Record<string, unknown> = { __proto__: 'x', constructor: 'c', 'a:unsaved:b': 'colon', emoji: '👩‍👩‍👧', lone: '\ud83d', big: 'x'.repeat(200_000), nul: 'a\u0000b' }
		q.put('__proto__', { __html: 'p' })
		for (const [id, v] of Object.entries(odd)) q.put(id, v)
		await close(q)
		table.dead = false
		await queue(table).ready
		expect(table.get('__proto__')).toEqual({ __html: 'p' })
		for (const [id, v] of Object.entries(odd)) expect(table.get(id), id).toEqual(v)
	})

	it('left entries that aren’t readable don’t stop the others', async () => {
		localStorage.setItem('notes:unsaved:x', '{not json')
		localStorage.setItem('notes:unsaved:y', JSON.stringify([{ id: 'n', value: 'ok', at: Date.now() }, { id: 3 }, null]))
		const table = new Table()
		await queue(table).ready
		expect(table.get('n')).toBe('ok')
	})
})

describe('saveQueue: two tabs', () => {
	it('stop() stops: a save that fails after it isn’t sent again over what a new queue saved', async () => {
		const table = new Table()
		let refuse!: () => void
		let first = true
		const q = queue(table, { save: (c, left) => (first ? ((first = false), new Promise((_, no) => (refuse = () => no(new Error('busy'))))) : table.save(c, left)) })
		await settle()
		q.put('n', 'older')
		await vi.advanceTimersByTimeAsync(400)
		q.stop() // The page is made again (a hot reload, a sign-in): a new queue takes over.
		const next = queue(table)
		await next.ready
		next.put('n', 'newer')
		await next.flush()
		refuse()
		await vi.advanceTimersByTimeAsync(5000)
		expect(table.get('n')).toBe('newer')
	})
	it('a save that failed a while ago doesn’t go over what another tab saved since', async () => {
		const table = new Table()
		const a = queue(table)
		const b = queue(table)
		await settle()
		table.failing = true
		a.put('n', 'from the tab that couldn’t save')
		await vi.advanceTimersByTimeAsync(310)
		table.failing = false
		await vi.advanceTimersByTimeAsync(100)
		b.put('n', 'an hour of work in the other tab')
		await b.flush()
		await vi.advanceTimersByTimeAsync(10_000) // The first tab tries again.
		expect(table.get('n')).toBe('an hour of work in the other tab')
	})
})

describe('saveQueue: signing out', () => {
	it('clear() forgets what other tabs of this person left too', async () => {
		const table = new Table()
		const a = queue(table)
		const b = queue(table)
		await settle()
		table.dead = true
		b.put('n', 'private to the person signing out')
		window.dispatchEvent(new Event('pagehide'))
		b.stop()
		a.clear()
		a.stop()
		expect(JSON.stringify(localStorage)).not.toContain('private')
	})
})

describe('changeTime', () => {
	it('is always later, whatever the clock does', () => {
		const a = changeTime()
		vi.setSystemTime(0)
		expect(changeTime()).toBeGreaterThan(a)
		expect(changeTime(a + 1e9)).toBeGreaterThan(a + 1e9)
	})
})

describe('keepUnsaved', () => {
	it('a value JSON can’t hold (a BigInt, a loop) doesn’t lose the others', () => {
		const loop: Record<string, unknown> = {}
		loop.self = loop
		const keep = keepUnsaved('k', () => [{ id: 'a', value: 'text', at: 1 }, { id: 'b', value: loop, at: 2 }], () => {})
		try {
			window.dispatchEvent(new Event('pagehide'))
		} finally {
			keep.stop()
		}
		expect(JSON.stringify(localStorage)).toContain('text')
	})
})

describe('persisted', () => {
	it('a value whose default is null comes back', () => {
		const a = persisted<string | null>('app:open', null)
		a.current = 'note 12'
		flushSync()
		a.dispose()
		expect(localStorage.getItem('app:open')).toBe('"note 12"')
		expect(persisted<string | null>('app:open', null).current).toBe('note 12')
	})
	it('two tabs changing different parts keep both', () => {
		const a = persisted('app:notes', { one: '', two: '' })
		const b = persisted('app:notes', { one: '', two: '' })
		a.current.one = 'written in tab A'
		flushSync()
		b.current.two = 'written in tab B'
		flushSync()
		expect(JSON.parse(localStorage.getItem('app:notes')!)).toEqual({ one: 'written in tab A', two: 'written in tab B' })
		a.dispose()
		b.dispose()
	})
	it('what couldn’t be read isn’t written over without a trace', () => {
		localStorage.setItem('app:draft', '{"text":"an hour of work"')
		const onerror = vi.fn()
		const p = persisted('app:draft', { text: '' }, { onerror })
		p.current.text = 'x'
		flushSync()
		const kept = Object.keys(localStorage).some((k) => localStorage.getItem(k)!.includes('an hour of work'))
		expect(kept || onerror.mock.calls.length > 0).toBe(true)
		p.dispose()
	})
	it('a save that failed goes again once there’s room, without another change', () => {
		const p = persisted('app:x', { text: '' })
		const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError')
		})
		p.current.text = 'typed while storage was full'
		flushSync()
		spy.mockRestore()
		window.dispatchEvent(new Event('pagehide'))
		expect(localStorage.getItem('app:x') ?? '').toContain('typed while')
		p.dispose()
	})
})

describe('SyncTracker', () => {
	const offline = () => {
		let on = $state(false)
		return { online: () => on, set: (v: boolean) => ((on = v), flushSync()) }
	}
	it('changes queued offline outlive the tab, or closing it asks', async () => {
		const net = offline()
		const sync = new SyncTracker({ online: net.online })
		void sync.run({ label: 'Name', save: async () => {} })
		expect(sync.queued).toBe(1)
		const e = new Event('beforeunload', { cancelable: true })
		window.dispatchEvent(e)
		window.dispatchEvent(new Event('pagehide'))
		expect(e.defaultPrevented || localStorage.length > 0).toBe(true)
		sync.destroy()
	})
	it('Retry doesn’t send an older value of the same cell over a newer one that saved', async () => {
		const sync = new SyncTracker({ online: () => true })
		let server = 'was'
		let fail = true
		await sync.run({ keys: ['t1:name'], save: async () => { if (fail) throw new Error('busy'); server = 'older' } })
		fail = false
		await sync.run({ keys: ['t1:name'], save: async () => void (server = 'newer') })
		sync.retry()
		await settle()
		expect(server).toBe('newer')
		sync.destroy()
	})
	it('Revert puts back what a cell had, not over a newer value that saved', async () => {
		const sync = new SyncTracker({ online: () => true })
		let shown = 'typed first'
		await sync.run({ keys: ['t1:name'], save: async () => Promise.reject(new Error('busy')), revert: () => (shown = 'before both') })
		shown = 'typed second'
		await sync.run({ keys: ['t1:name'], save: async () => {} })
		sync.revert()
		expect(shown).toBe('typed second')
		sync.destroy()
	})
	it('two quick saves of one cell land in order when the first is slower', async () => {
		const sync = new SyncTracker({ online: () => true })
		let server = 'was'
		const save = (v: string, ms: number) => () => new Promise<void>((r) => setTimeout(() => ((server = v), r()), ms))
		void sync.run({ keys: ['t1:name'], save: save('older', 500) })
		void sync.run({ keys: ['t1:name'], save: save('newer', 50) })
		await vi.advanceTimersByTimeAsync(1000)
		expect(server).toBe('newer')
		sync.destroy()
	})
	it('changes queued offline go in the order they were made', async () => {
		const net = offline()
		const sync = new SyncTracker({ online: net.online })
		let server = 'was'
		const save = (v: string, ms: number) => () => new Promise<void>((r) => setTimeout(() => ((server = v), r()), ms))
		void sync.run({ keys: ['t1:name'], save: save('older', 500) })
		void sync.run({ keys: ['t1:name'], save: save('newer', 50) })
		net.set(true)
		await vi.advanceTimersByTimeAsync(1000)
		expect(server).toBe('newer')
		sync.destroy()
	})
})
