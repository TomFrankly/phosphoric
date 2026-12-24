import { describe, expect, it } from 'vitest'
import { applyTreeOp, findNode, indentOp, moveToSectionOp, newTreeId, nudgeOp, nudgeSectionOp, outdentOp, treeRows, type TreeSection } from './tree-ops'

const tree = (): TreeSection[] => [
	{
		id: 'guides',
		label: 'Guides',
		nodes: [
			{ id: 'a', label: 'A', children: [{ id: 'a1', label: 'A1' }, { id: 'a2', label: 'A2' }] },
			{ id: 'b', label: 'B' },
			{ id: 'c', label: 'C' },
		],
	},
	{ id: 'ref', label: 'Reference', nodes: [{ id: 'r', label: 'R' }] },
	{ id: 'empty', label: 'Empty', nodes: [] },
]
const ids = (t: TreeSection[], s = 0) => t[s].nodes.map((n) => n.id)

describe('applyTreeOp', () => {
	it('leaves the old tree as it was', () => {
		const t = tree()
		const before = JSON.stringify(t)
		applyTreeOp(t, { op: 'remove', id: 'a' })
		expect(JSON.stringify(t)).toBe(before)
	})

	it('moves a node down among its siblings, counting the list with it still in', () => {
		expect(ids(applyTreeOp(tree(), { op: 'move', id: 'a', section: 'guides', index: 2 }))).toEqual(['b', 'a', 'c'])
		expect(ids(applyTreeOp(tree(), { op: 'move', id: 'c', section: 'guides', index: 0 }))).toEqual(['c', 'a', 'b'])
	})

	it('nests a node under another and takes what is under it along', () => {
		const t = applyTreeOp(tree(), { op: 'move', id: 'a', section: 'guides', parent: 'b', index: 0 })
		expect(ids(t)).toEqual(['b', 'c'])
		expect(findNode(t, 'a')?.parent?.id).toBe('b')
		expect(findNode(t, 'a1')?.parent?.id).toBe('a')
	})

	it('refuses to put a node under itself', () => {
		expect(() => applyTreeOp(tree(), { op: 'move', id: 'a', section: 'guides', parent: 'a1', index: 0 })).toThrow(/under itself/)
	})

	it('moves a node to another section', () => {
		const t = applyTreeOp(tree(), { op: 'move', id: 'a1', section: 'ref', index: 1 })
		expect(ids(t, 1)).toEqual(['r', 'a1'])
		expect(findNode(t, 'a')?.list[0].children?.map((n) => n.id)).toEqual(['a2'])
	})

	it('removes a node and moves what was under it up', () => {
		expect(ids(applyTreeOp(tree(), { op: 'remove', id: 'a' }))).toEqual(['a1', 'a2', 'b', 'c'])
	})

	it('adds, renames and tidies away empty children', () => {
		let t = applyTreeOp(tree(), { op: 'add', node: { id: 'x', label: ' X ' }, section: 'guides', parent: 'b' })
		expect(findNode(t, 'x')?.list[0].label).toBe('X')
		t = applyTreeOp(t, { op: 'rename', id: 'x', label: 'Y' })
		expect(findNode(t, 'x')?.list[0].label).toBe('Y')
		t = applyTreeOp(t, { op: 'move', id: 'x', section: 'guides', index: 0 })
		expect(findNode(t, 'b')?.list[findNode(t, 'b')!.index].children).toBeUndefined()
		expect(() => applyTreeOp(t, { op: 'rename', id: 'x', label: '  ' })).toThrow()
	})

	it('adds, renames, moves and deletes sections; only an empty one goes', () => {
		let t = applyTreeOp(tree(), { op: 'addSection', id: 'new', label: 'New', index: 0 })
		expect(t.map((s) => s.id)).toEqual(['new', 'guides', 'ref', 'empty'])
		t = applyTreeOp(t, { op: 'moveSection', section: 'new', to: 3 })
		expect(t.map((s) => s.id)).toEqual(['guides', 'ref', 'empty', 'new'])
		t = applyTreeOp(t, { op: 'renameSection', section: 'new', label: 'Later' })
		expect(t[3].label).toBe('Later')
		expect(() => applyTreeOp(t, { op: 'deleteSection', section: 'guides' })).toThrow(/first/)
		expect(applyTreeOp(t, { op: 'deleteSection', section: 'empty' }).map((s) => s.id)).toEqual(['guides', 'ref', 'new'])
	})
})

describe('the keyboard route for every drag', () => {
	it('nudges up and down, not past the ends', () => {
		const t = tree()
		expect(ids(applyTreeOp(t, nudgeOp(t, 'b', 1)!))).toEqual(['a', 'c', 'b'])
		expect(ids(applyTreeOp(t, nudgeOp(t, 'b', -1)!))).toEqual(['b', 'a', 'c'])
		expect(nudgeOp(t, 'a', -1)).toBeNull()
		expect(nudgeOp(t, 'c', 1)).toBeNull()
	})

	it('indents under the node above, at its end, and outdents to just after the parent', () => {
		const t = tree()
		expect(indentOp(t, 'a')).toBeNull()
		const t2 = applyTreeOp(t, indentOp(t, 'b')!)
		expect(findNode(t2, 'a')!.list[0].children!.map((n) => n.id)).toEqual(['a1', 'a2', 'b'])
		expect(outdentOp(t, 'a')).toBeNull()
		expect(ids(applyTreeOp(t, outdentOp(t, 'a1')!))).toEqual(['a', 'a1', 'b', 'c'])
	})

	it('moves to the end of another section, and sections up and down', () => {
		const t = tree()
		expect(ids(applyTreeOp(t, moveToSectionOp(t, 'a', 'ref')!), 1)).toEqual(['r', 'a'])
		expect(ids(applyTreeOp(t, moveToSectionOp(t, 'a', 'guides')!))).toEqual(['b', 'c', 'a'])
		expect(moveToSectionOp(t, 'c', 'guides')).toBeNull()
		expect(nudgeSectionOp(t, 'guides', -1)).toBeNull()
		expect(applyTreeOp(t, nudgeSectionOp(t, 'guides', 1)!).map((s) => s.id)).toEqual(['ref', 'guides', 'empty'])
	})
})

describe('treeRows and newTreeId', () => {
	it('lists headings and open nodes in reading order with their levels', () => {
		const open = new Set(['section:guides', 'a'])
		const rows = treeRows(tree(), (k) => open.has(k))
		expect(rows.map((r) => `${r.key}@${r.level}`)).toEqual(['section:guides@1', 'a@2', 'a1@3', 'a2@3', 'b@2', 'c@2', 'section:ref@1', 'section:empty@1'])
	})

	it('draws a section with no label as a plain list', () => {
		const rows = treeRows([{ id: 'only', nodes: [{ id: 'x', label: 'X' }] }], () => true)
		expect(rows.map((r) => `${r.key}@${r.level}`)).toEqual(['x@1'])
	})

	it('makes an id from a label that is not taken yet', () => {
		expect(newTreeId(tree(), 'B')).toBe('b-2')
		expect(newTreeId(tree(), 'Getting started!')).toBe('getting-started')
	})
})
