// The flat rows of a tree: what shows, in order, and what keys, nesting and typed letters mean there.
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_ROW, firstChild, flatIndex, flatKeyMove, flatTypeahead, flattenTree, isUnder, parentIndex, pathKeys, subtreeEnd, treeRows } from './flat'
import { Tree } from './tree'

type N = { id: string; kids?: N[] }
const n = (id: string, ...kids: N[]): N => ({ id, kids: kids.length ? kids : undefined })
/** The tree: a (a1 (a1x), a2), b, c (c1). */
const roots = [n('a', n('a1', n('a1x')), n('a2')), n('b'), n('c', n('c1'))]
const flat = (open: string[], extra: Partial<Parameters<typeof flattenTree<N>>[1]> = {}) =>
	flattenTree(roots, { key: (x) => x.id, children: (x) => x.kids, expanded: (x) => open.includes(x.id), ...extra })
const keys = (rows: { key: string }[]) => rows.map((r) => r.key)

describe('flattenTree', () => {
	it('lists only the rows whose parents are all open, in order', () => {
		expect(keys(flat([]))).toEqual(['a', 'b', 'c'])
		expect(keys(flat(['a']))).toEqual(['a', 'a1', 'a2', 'b', 'c'])
		expect(keys(flat(['a', 'a1', 'c']))).toEqual(['a', 'a1', 'a1x', 'a2', 'b', 'c', 'c1'])
		// Open, but inside a closed row: not shown.
		expect(keys(flat(['a1']))).toEqual(['a', 'b', 'c'])
	})

	it('gives each row its depth, parent and place among its siblings', () => {
		const rows = flat(['a', 'a1'])
		expect(rows.map((r) => [r.key, r.depth, r.parent, r.pos, r.size])).toEqual([
			['a', 0, null, 1, 3],
			['a1', 1, 'a', 1, 2],
			['a1x', 2, 'a1', 1, 1],
			['a2', 1, 'a', 2, 2],
			['b', 0, null, 2, 3],
			['c', 0, null, 3, 3],
		])
	})

	it('says which rows can open and which are open', () => {
		const rows = flat(['a', 'b'])
		const of = (k: string) => rows.find((r) => r.key === k)!
		expect([of('a').expandable, of('a').expanded]).toEqual([true, true])
		expect([of('a1').expandable, of('a1').expanded]).toEqual([true, false])
		// Marked open with nothing inside: not expandable, so not open.
		expect([of('b').expandable, of('b').expanded]).toEqual([false, false])
	})

	it('reads children only for open rows when hasChildren answers for the closed ones', () => {
		const children = vi.fn((x: N) => x.kids)
		const rows = flattenTree(roots, { key: (x) => x.id, children, hasChildren: (x) => !!x.kids, expanded: (x) => x.id === 'a' })
		expect(children.mock.calls.map((c) => c[0].id)).toEqual(['a'])
		expect(rows.find((r) => r.key === 'c')!.expandable).toBe(true)
	})

	it('puts an empty row under an open row that may hold rows and has none', () => {
		const rows = flat(['b'], { expandable: () => true })
		const at = rows.findIndex((r) => r.key === 'b')
		expect(rows[at].expanded).toBe(true)
		expect(rows[at + 1]).toMatchObject({ key: 'b' + EMPTY_ROW, empty: true, depth: 1, parent: 'b' })
		// Closed, it has none.
		expect(flat([], { expandable: () => true }).some((r) => r.empty)).toBe(false)
	})

	it('counts children not loaded yet as none', () => {
		const rows = flattenTree([n('x')], { key: (x) => x.id, children: () => undefined, expanded: () => true })
		expect(rows).toHaveLength(1)
		expect(rows[0].expandable).toBe(false)
	})

	it('flattens a tree deeper than the call stack', () => {
		let deep = n('leaf')
		for (let i = 0; i < 20_000; i++) deep = n(`d${i}`, deep)
		const rows = flattenTree([deep], { key: (x) => x.id, children: (x) => x.kids, expanded: () => true })
		expect(rows).toHaveLength(20_001)
		expect(rows[rows.length - 1]).toMatchObject({ key: 'leaf', depth: 20_000 })
	})

	it('flattens a hundred thousand rows quickly', () => {
		const big = Array.from({ length: 100 }, (_, i) => n(`f${i}`, ...Array.from({ length: 1000 }, (_, k) => n(`f${i}-${k}`))))
		const t = performance.now()
		const rows = flattenTree(big, { key: (x) => x.id, children: (x) => x.kids, expanded: () => true })
		expect(rows).toHaveLength(100_100)
		expect(performance.now() - t).toBeLessThan(500)
	})
})

describe('treeRows', () => {
	it('flattens a Tree, reading only the open nodes', () => {
		const tree = new Tree([
			{ id: 'p', parent: null, order: 'a0', kind: 'page', title: 'P' },
			{ id: 'p1', parent: 'p', order: 'a0', kind: 'page', title: 'P1' },
			{ id: 'q', parent: null, order: 'a1', kind: 'page', title: 'Q' },
		])
		expect(keys(treeRows(tree, () => false))).toEqual(['p', 'q'])
		const rows = treeRows(tree, (id) => id === 'p')
		expect(rows.map((r) => [r.key, r.depth, r.expandable])).toEqual([
			['p', 0, true],
			['p1', 1, false],
			['q', 0, false],
		])
		expect(keys(treeRows(tree, () => true, { parent: 'p' }))).toEqual(['p1'])
	})
})

describe('nesting', () => {
	const rows = flat(['a', 'a1', 'c'])
	const at = flatIndex(rows)
	it('finds where a row’s rows end', () => {
		expect(subtreeEnd(rows, at.get('a')!)).toBe(at.get('b'))
		expect(subtreeEnd(rows, at.get('a1')!)).toBe(at.get('a2'))
		expect(subtreeEnd(rows, at.get('b')!)).toBe(at.get('b')! + 1)
		expect(subtreeEnd(rows, at.get('c')!)).toBe(rows.length)
	})
	it('knows what is under what', () => {
		expect(isUnder(rows, at.get('a')!, at.get('a1x')!)).toBe(true)
		expect(isUnder(rows, at.get('a')!, at.get('b')!)).toBe(false)
		expect(isUnder(rows, at.get('a1')!, at.get('a')!)).toBe(false)
		expect(isUnder(rows, at.get('a')!, at.get('a')!)).toBe(false)
	})
	it('finds a row’s first child and its parent', () => {
		expect(firstChild(rows, at.get('a')!)?.key).toBe('a1')
		expect(firstChild(rows, at.get('a2')!)).toBeUndefined()
		expect(parentIndex(rows, at.get('a1x')!)).toBe(at.get('a1'))
		expect(parentIndex(rows, at.get('b')!)).toBe(-1)
	})
	it('lists the rows to open to show a node, outermost first', () => {
		const parents: Record<string, string | null> = { a1x: 'a1', a1: 'a', a: null }
		expect(pathKeys('a1x', (k) => parents[k])).toEqual(['a', 'a1'])
		expect(pathKeys('a', (k) => parents[k])).toEqual([])
		// A loop in the records ends, it doesn't hang.
		expect(pathKeys('x', (k) => (k === 'x' ? 'y' : 'x'))).toEqual(['y'])
	})
})

describe('flatKeyMove', () => {
	const rows = flat(['a', 'a1'])
	const at = flatIndex(rows)
	const move = (from: string, key: string, opts = {}) => {
		const m = flatKeyMove(rows, at.get(from)!, key, opts)
		return m && 'focus' in m ? rows[m.focus].key : m
	}
	it('walks the rows, and stops at the ends so the key can go on outside the tree', () => {
		expect([move('a', 'ArrowDown'), move('a1x', 'ArrowDown'), move('a2', 'ArrowUp')]).toEqual(['a1', 'a2', 'a1x'])
		expect([move('a', 'ArrowUp'), move('c', 'ArrowDown')]).toEqual([null, null])
		expect([move('a2', 'Home'), move('a2', 'End')]).toEqual(['a', 'c'])
		expect([move('a', 'Home'), move('c', 'End')]).toEqual([null, null])
	})
	it('moves a page at a time', () => {
		expect([move('a', 'PageDown', { page: 2 }), move('c', 'PageUp', { page: 2 }), move('a', 'PageDown', { page: 50 })]).toEqual(['a1x', 'a2', 'c'])
		expect([move('c', 'PageDown', { page: 2 }), move('a', 'PageUp', { page: 2 })]).toEqual([null, null])
	})
	it('opens, steps in, closes and steps out', () => {
		expect(move('c', 'ArrowRight')).toEqual({ expand: true })
		expect(move('a', 'ArrowRight')).toBe('a1')
		expect(move('b', 'ArrowRight')).toBeNull()
		expect(move('a', 'ArrowLeft')).toEqual({ expand: false })
		expect(move('a1x', 'ArrowLeft')).toBe('a1')
		expect(move('b', 'ArrowLeft')).toBeNull()
	})
	it('swaps in and out right to left', () => {
		expect(move('c', 'ArrowLeft', { rtl: true })).toEqual({ expand: true })
		expect(move('a1x', 'ArrowRight', { rtl: true })).toBe('a1')
	})
	it('steps over empty rows and leaves other keys alone', () => {
		const withEmpty = flat(['b'], { expandable: () => true })
		const b = withEmpty.findIndex((r) => r.key === 'b')
		expect(flatKeyMove(withEmpty, b, 'ArrowDown')).toEqual({ focus: b + 2 })
		// Open with only its empty row: nothing to step into.
		expect(flatKeyMove(withEmpty, b, 'ArrowRight')).toBeNull()
		expect(flatKeyMove(withEmpty, b + 2, 'ArrowUp')).toEqual({ focus: b })
		expect(move('a', 'Enter')).toBeNull()
		expect(flatKeyMove(rows, 99, 'ArrowDown')).toBeNull()
	})
})

describe('flatTypeahead', () => {
	const rows = ['Apple', 'banana', 'Avocado', 'Berry'].map((label): { label: string; empty?: true } => ({ label }))
	const find = (from: number, text: string) => flatTypeahead(rows, from, text, (r) => r.label)
	it('goes to the next row that starts with the letter, wrapping round', () => {
		expect([find(0, 'b'), find(1, 'b'), find(3, 'b'), find(0, 'a'), find(2, 'A')]).toEqual([1, 3, 1, 2, 0])
	})
	it('the same letter again walks on; a word can stay where it is', () => {
		expect(find(0, 'aa')).toBe(2)
		expect(find(1, 'ba')).toBe(1)
		expect(find(0, 'be')).toBe(3)
	})
	it('finds nothing when nothing starts with it', () => {
		expect([find(0, 'z'), find(0, ''), flatTypeahead([], 0, 'a', () => '')]).toEqual([-1, -1, -1])
	})
})
