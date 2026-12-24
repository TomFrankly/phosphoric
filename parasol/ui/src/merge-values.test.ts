// Two changes of one thing put together: both stay where they touch different parts, and one is never dropped without saying so.
import { describe, expect, it } from 'vitest'
import { mergeDoc, mergeList, mergeValue } from './merge-values'

const p = (text: string, id?: string) => ({ type: 'paragraph', ...(id ? { attrs: { id } } : {}), content: [{ type: 'text', text }] })
const page = (...content: object[]) => ({ type: 'doc', content })
const words = (d: unknown) => (d as { content: ReturnType<typeof p>[] }).content.map((b) => b.content[0].text)

describe('mergeValue', () => {
	it('takes each side’s keys, deep, and mine where both changed one', () => {
		expect(mergeValue({ a: 1, b: { x: 1, y: 1 }, c: 1 }, { a: 2, b: { x: 2, y: 1 }, c: 1 }, { a: 3, b: { x: 1, y: 2 }, c: 1, d: 4 })).toEqual({ a: 2, b: { x: 2, y: 2 }, c: 1, d: 4 })
	})
	it('drops what one took away, unless the other changed it', () => {
		expect(mergeValue({ a: 1, b: 1 }, { b: 1 }, { a: 1, b: 2 })).toEqual({ b: 2 })
		expect(mergeValue({ a: 1 }, {}, { a: 2 })).toEqual({ a: 2 })
	})
	it('keeps keys named like an object’s own', () => {
		const merged = mergeValue({}, JSON.parse('{"__proto__":1}'), { constructor: 2 }) as object
		expect(Object.keys(merged).sort()).toEqual(['__proto__', 'constructor'])
	})
	it('lists: what each added stays, what either removed goes', () => {
		expect(mergeValue(['a', 'b', 'c'], ['a', 'b', 'c', 'mine'], ['theirs', 'a', 'c'])).toEqual(['theirs', 'a', 'c', 'mine'])
	})
})

describe('mergeList', () => {
	it('merges the items both hold by id, in the order of the one that moved them', () => {
		const base = [{ id: 'a', n: 1 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }]
		const mine = [{ id: 'a', n: 2 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }, { id: 'd', n: 1 }]
		const theirs = [{ id: 'c', n: 1 }, { id: 'b', n: 3 }, { id: 'a', n: 1 }]
		expect(mergeList(base, mine, theirs)).toEqual([{ id: 'c', n: 1 }, { id: 'd', n: 1 }, { id: 'b', n: 3 }, { id: 'a', n: 2 }])
	})
})

for (const ids of [false, true])
	describe(`mergeDoc, blocks ${ids ? 'with ids' : 'without ids'}`, () => {
		const b = (text: string, id: string) => p(text, ids ? id : undefined)
		const base = page(b('One', '1'), b('Two', '2'), b('Three', '3'))
		it('takes both when they changed different blocks, next to each other too', () => {
			const { doc, conflict } = mergeDoc(base, page(b('One', '1'), b('Two!', '2'), b('Three', '3')), page(b('One, longer', '1'), b('Two', '2'), b('Three', '3')))
			expect(words(doc)).toEqual(['One, longer', 'Two!', 'Three'])
			expect(conflict).toBe(false)
		})
		it('keeps blocks added and drops blocks removed on either side', () => {
			const { doc, conflict } = mergeDoc(base, page(b('One', '1'), b('Two', '2'), b('Three', '3'), b('Mine', '4')), page(b('Theirs', '5'), b('One', '1'), b('Three', '3')))
			expect(words(doc)).toEqual(['Theirs', 'One', 'Three', 'Mine'])
			expect(conflict).toBe(false)
		})
		it('keeps mine and says so when both changed one block', () => {
			const { doc, conflict } = mergeDoc(base, page(b('One mine', '1'), b('Two', '2'), b('Three', '3')), page(b('One theirs', '1'), b('Two', '2'), b('Three.', '3')))
			expect(words(doc)).toEqual(['One mine', 'Two', 'Three.'])
			expect(conflict).toBe(true)
		})
	})

it('mergeDoc takes text line by line', () => {
	expect(mergeDoc('a\nb\nc', 'a\nb\nc!', 'a?\nb\nc')).toEqual({ doc: 'a?\nb\nc!', conflict: false })
})
it('mergeDoc: a block one deleted while the other wrote in it stays', () => {
	const base = page(p('One', '1'), p('Two', '2'))
	expect(words(mergeDoc(base, page(p('One', '1')), page(p('One', '1'), p('Two, longer', '2'))).doc)).toEqual(['One', 'Two, longer'])
	expect(words(mergeDoc(base, page(p('One', '1'), p('Two!', '2')), page(p('One', '1'))).doc)).toEqual(['One', 'Two!'])
})
