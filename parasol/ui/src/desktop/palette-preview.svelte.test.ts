// The palette's preview logic (palette-preview.svelte.ts): `load` answers kept per row, asked once,
// dropped after the palette closes; and where the typed words are in a preview's text.
import { describe, expect, it } from 'vitest'
import { PreviewLoads, wordRanges } from './palette-preview.svelte'

describe('PreviewLoads', () => {
	it('has an answer at hand at once, and asks once per row', () => {
		const loads = new PreviewLoads()
		let asked = 0
		const load = () => (asked++, { body: 'Opening lines' })
		loads.ask('p/a', load)
		expect(loads.get('p/a')).toEqual({ body: 'Opening lines' })
		loads.ask('p/a', load)
		expect(asked).toBe(1)
	})
	it('fills in a promised answer when it comes, and asks only once while it is coming', async () => {
		const loads = new PreviewLoads()
		let asked = 0
		let done!: (v: { body: string }) => void
		const load = () => (asked++, new Promise<{ body: string }>((r) => (done = r)))
		loads.ask('p/a', load)
		loads.ask('p/a', load)
		expect(asked).toBe(1)
		expect(loads.has('p/a')).toBe(true)
		expect(loads.get('p/a')).toBeUndefined()
		done({ body: 'Later' })
		await Promise.resolve()
		expect(loads.get('p/a')).toEqual({ body: 'Later' })
	})
	it('keeps null for a load that fails or throws, so it is not asked again', async () => {
		const loads = new PreviewLoads()
		loads.ask('p/a', () => {
			throw new Error('no')
		})
		loads.ask('p/b', () => Promise.reject(new Error('no')))
		await Promise.resolve()
		await Promise.resolve()
		expect(loads.get('p/a')).toBeNull()
		expect(loads.get('p/b')).toBeNull()
	})
	it('drops an answer that comes after clear', async () => {
		const loads = new PreviewLoads()
		let done!: (v: { body: string }) => void
		loads.ask('p/a', () => new Promise((r) => (done = r)))
		loads.clear()
		done({ body: 'Stale' })
		await Promise.resolve()
		expect(loads.get('p/a')).toBeUndefined()
		expect(loads.has('p/a')).toBe(false)
	})
})

describe('wordRanges', () => {
	it('finds every word, ignoring case, merged and in order', () => {
		expect(wordRanges('The white whale', 'whale wh')).toEqual([
			[4, 6],
			[10, 15],
		])
		expect(wordRanges('Vermeer and VERMEER', 'vermeer')).toEqual([
			[0, 7],
			[12, 19],
		])
	})
	it('skips one-letter words beside longer ones, but a one-letter query is marked', () => {
		expect(wordRanges('a cat sat', 'a cat')).toEqual([[2, 5]])
		expect(wordRanges('a cat', 'a')).toEqual([
			[0, 1],
			[3, 4],
		])
	})
	it('gives nothing for an empty query or text', () => {
		expect(wordRanges('text', '  ')).toEqual([])
		expect(wordRanges('', 'x')).toEqual([])
	})
})
