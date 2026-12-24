/**
 * What `persisted` does to a value it can't use. The person has only opened the app: what's in
 * storage was theirs, and it has to still be there for a version that can read it.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { persisted } from './persisted.svelte'

afterEach(() => localStorage.clear())

const KEY = 't:loss'
/** Opens the app as it is: makes the value and lets its effects run. */
const visit = <T,>(initial: T, options?: Parameters<typeof persisted<T>>[2]) => {
	const p = persisted(KEY, initial, options)
	flushSync()
	return p
}

describe('persisted keeps what it can’t read until something changes', () => {
	it('a value a newer version saved, which this version’s `valid` turns away', () => {
		const newer = JSON.stringify({ notes: { a: { text: 'Mine' } } })
		localStorage.setItem(KEY, newer)
		visit({ notes: [] as string[] }, (v) => Array.isArray((v as { notes: unknown }).notes)).dispose()
		expect(localStorage.getItem(KEY)).toBe(newer)
	})

	it('a value of another type (a list that became an object)', () => {
		const newer = JSON.stringify({ items: ['a', 'b'] })
		localStorage.setItem(KEY, newer)
		visit('').dispose()
		expect(localStorage.getItem(KEY)).toBe(newer)
	})

	it('a value that isn’t JSON', () => {
		localStorage.setItem(KEY, '{"notes":["Mine"]')
		visit({ notes: [] as string[] }).dispose()
		expect(localStorage.getItem(KEY)).toBe('{"notes":["Mine"]')
	})

	it('with `sync`, a value a newer version saves in another tab while this one is open', () => {
		const p = visit({ notes: [] as string[] }, { sync: true, valid: (v) => Array.isArray((v as { notes: unknown }).notes) })
		const newer = JSON.stringify({ notes: { a: { text: 'Mine' } } })
		localStorage.setItem(KEY, newer)
		window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: newer }))
		flushSync()
		p.dispose()
		expect(localStorage.getItem(KEY)).toBe(newer)
	})
})

describe('persisted', () => {
	it('gives a default list back when an object is stored, so the app doesn’t break at start', () => {
		localStorage.setItem(KEY, '{"0":"a"}')
		const p = visit([] as string[])
		expect(Array.isArray(p.current)).toBe(true)
		p.dispose()
	})

	it('gives a default back for null inside an object', () => {
		localStorage.setItem(KEY, '{"notes":null}')
		const p = visit({ notes: [] as string[] })
		expect(() => p.current.notes.map((n) => n)).not.toThrow()
		p.dispose()
	})
})
