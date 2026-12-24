// KeptCopies: a copy is held whatever the browser's storage says, and goes into storage as soon as there's room.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KeptCopies } from './copies.svelte'

const full = () =>
	vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
		throw new DOMException('full', 'QuotaExceededError')
	})
const asks = () => {
	const e = new Event('beforeunload', { cancelable: true })
	window.dispatchEvent(e)
	return e.defaultPrevented
}
const words = (text: string) => ({ of: 'a', why: 'refused' as const, value: { values: { name: text } } })
const open: KeptCopies[] = []
const copies = (key: string | null = 'k') => {
	const c = new KeptCopies(key)
	open.push(c)
	return c
}

beforeEach(() => {
	localStorage.clear()
	vi.useFakeTimers()
})
afterEach(() => {
	vi.restoreAllMocks()
	for (const c of open.splice(0)) c.discard()
	vi.useRealTimers()
})

describe('KeptCopies', () => {
	it('keeps one across visits, once', () => {
		const c = copies()
		expect([c.keep(words('x')), c.keep(words('x')), c.unkept, asks()]).toEqual([true, true, false, false])
		expect(copies().list).toMatchObject([{ of: 'a', why: 'refused', value: { values: { name: 'x' } } }])
	})
	it('holds one there’s no room for, asks before closing, and stores it when there’s room', async () => {
		const room = full()
		const [c, stored] = [copies(), vi.fn()]
		expect(c.keep(words('x'), stored)).toBe(false)
		expect(c.list).toMatchObject([{ value: { values: { name: 'x' } }, unkept: true }])
		expect([c.unkept, asks()]).toEqual([true, true])
		// Another tab's news doesn't drop it.
		c.read()
		await vi.advanceTimersByTimeAsync(20_000)
		expect([c.list.length, stored.mock.calls.length]).toEqual([1, 0])
		room.mockRestore()
		await vi.advanceTimersByTimeAsync(5001)
		expect([c.unkept, asks(), stored.mock.calls.length, vi.getTimerCount()]).toEqual([false, false, 1, 0])
		expect(c.list[0].unkept).toBe(undefined)
		expect(copies().list).toMatchObject([{ name: c.list[0].name, value: { values: { name: 'x' } } }])
	})
	it('tries again as the page leaves, and when another copy is discarded', () => {
		const c = copies()
		c.keep(words('one'))
		let room = full()
		c.keep(words('two'))
		room.mockRestore()
		expect([asks(), c.unkept]).toEqual([false, false])
		room = full()
		c.keep(words('three'))
		room.mockRestore()
		c.discard(c.list[0].name)
		expect(copies().list.map((k) => (k.value as { values: { name: string } }).values.name)).toEqual(['two', 'three'])
	})
	it('discarding one that didn’t fit lets go of it, and says so', () => {
		full()
		const [c, done] = [copies(), vi.fn()]
		c.keep(words('x'), done)
		c.discard(c.list[0].name)
		expect([c.list, c.unkept, asks(), done.mock.calls.length, vi.getTimerCount()]).toEqual([[], false, false, 1, 0])
	})
	it('keepIfRoom holds nothing that doesn’t fit', () => {
		const room = full()
		const c = copies()
		expect([c.keepIfRoom(words('x')), c.list, asks()]).toEqual([false, [], false])
		room.mockRestore()
		expect([c.keepIfRoom(words('x')), c.list.length]).toEqual([true, 1])
	})
	it('without a key, holds them for this visit', () => {
		full()
		const c = copies(null)
		expect([c.keep(words('x')), c.list.length, c.unkept, asks()]).toEqual([true, 1, false, false])
	})
})
