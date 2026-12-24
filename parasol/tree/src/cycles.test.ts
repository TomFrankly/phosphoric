// Parents that go in a circle. `move` refuses to make one, but two people's moves can meet in a
// sync (`insert` checks no rules), and a server can send one. Nothing may hang or overflow, and
// nothing inside may be lost.
import { describe, expect, it } from 'vitest'
import { treeRows } from './flat'
import { pagesService } from './service'
import { Tree } from './tree'
import type { TreeNode } from './types'

const node = (id: string, parent: string | null): TreeNode => ({ id, parent, kind: 'page', title: id, order: '' }) as TreeNode
/** a > b > c > a, with d inside c, and an ordinary page beside them. */
const circle = () => new Tree([node('a', 'c'), node('b', 'a'), node('c', 'b'), node('d', 'c'), node('own', 'own'), node('ok', null)])

describe('parents in a circle', () => {
	it('can be read: each node once', () => {
		const tree = circle()
		expect(tree.descendants('a').map((n) => n.id).sort()).toEqual(['b', 'c', 'd'])
		expect(tree.descendants('own')).toEqual([])
		expect(tree.path('d').map((n) => n.id)).toEqual(['a', 'b', 'c', 'd'])
		expect(treeRows(tree, () => true).map((r) => r.key)).toEqual(['ok'])
		// A sidebar rooted inside it, all open: each row once.
		expect(treeRows(tree, () => true, { parent: 'a' }).map((r) => r.key).sort()).toEqual(['a', 'b', 'c', 'd'])
	})
	it('can be put in the trash, brought back, deleted and moved out', () => {
		const tree = circle()
		const heard: string[][] = []
		tree.subscribe((e) => heard.push(e.ids))
		expect(tree.trash('a')).toBe(true)
		expect(tree.restore('a')).toBe(true)
		expect(heard.map((ids) => [...ids].sort())).toEqual([['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd']])
		expect(tree.move('a', null)).toBe(true)
		expect(tree.descendants('a').map((n) => n.id)).toEqual(['b', 'c', 'd'])
		expect(tree.purge('a')).toBe(true)
		expect(tree.all().map((n) => n.id).sort()).toEqual(['ok', 'own'])
	})
	it('can be duplicated, each page once', () => {
		const tree = circle()
		const id = pagesService(tree).duplicate('a')!
		expect(tree.descendants(id).map((n) => n.title)).toEqual(['b', 'c', 'd'])
	})
})

describe('a very deep tree', () => {
	it('can be read, put in the trash and deleted', () => {
		const n = 20_000
		const tree = new Tree(Array.from({ length: n }, (_, i) => node(`n${i}`, i ? `n${i - 1}` : null)))
		expect(tree.descendants('n0')).toHaveLength(n - 1)
		expect(tree.trash('n0')).toBe(true)
		expect(tree.purge('n0')).toBe(true)
		expect(tree.size).toBe(0)
	})
})

describe('ids named like an object’s own parts', () => {
	it('are ids like any other', () => {
		const ids = ['__proto__', 'constructor', 'toString']
		const tree = new Tree(ids.map((id, i) => node(id, i ? ids[i - 1] : null)))
		expect(tree.descendants('__proto__').map((n) => n.id)).toEqual(['constructor', 'toString'])
		expect(treeRows(tree, () => true)).toHaveLength(3 + 0)
		expect(tree.get('hasOwnProperty')).toBeUndefined()
	})
})
