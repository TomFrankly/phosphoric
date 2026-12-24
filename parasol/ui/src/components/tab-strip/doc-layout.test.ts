import { describe, expect, it } from 'vitest'
import { DocLayout, minSize, resizePair, type DocNode } from './doc-layout.svelte'

/** The tree as text: groups as their documents, splits as dir(…). */
function shape(n: DocNode<string>): string {
	return n.kind === 'group' ? n.tabs.tabs.map((t) => t.doc).join(',') : `${n.dir}(${n.children.map(shape).join(' | ')})`
}

describe('DocLayout', () => {
	it('starts as one group and opens into it', () => {
		const l = new DocLayout<string>()
		l.open('a')
		l.open('b', 'new')
		expect(shape(l.root)).toBe('a,b')
		expect(l.doc).toBe('b')
	})

	it('splits right with the open document again, and the new group is active', () => {
		const l = new DocLayout<string>({ open: ['a', 'b'], active: 1 })
		const g = l.split(l.group.id, 'right')
		expect(shape(l.root)).toBe('row(a,b | b)')
		expect(l.activeId).toBe(g)
		l.open('c')
		expect(shape(l.root)).toBe('row(a,b | c)')
		expect(l.doc).toBe('c')
	})

	it('joins a split of the same direction, and nests the other direction', () => {
		const l = new DocLayout<string>({ open: ['a'] })
		const first = l.group.id
		l.split(first, 'right', { doc: 'b' })
		l.split(first, 'right', { doc: 'c' })
		expect(shape(l.root)).toBe('row(a | c | b)')
		expect(l.root.kind === 'split' && l.root.sizes).toEqual([0.25, 0.25, 0.5])
		l.split(first, 'down', { doc: 'd' })
		expect(shape(l.root)).toBe('row(column(a | d) | c | b)')
	})

	it('at maxGroups a split opens in the group on that side instead of making another', () => {
		const l = new DocLayout<string>({ open: ['a', 'b'] })
		l.maxGroups = 2
		const first = l.group.id
		const second = l.split(first, 'right', { doc: 'c' })
		expect(shape(l.root)).toBe('row(a,b | c)')
		expect(l.split(first, 'right', { doc: 'd' })).toBe(second)
		expect(shape(l.root)).toBe('row(a,b | c,d)')
		expect(l.doc).toBe('d')
		// A tab moves there; no side has one, the other group takes it.
		const b = l.groupOf(first)!.tabs.tabs.find((t) => t.doc === 'b')!.id
		l.split(first, 'down', { tab: b })
		expect(shape(l.root)).toBe('row(a | c,d,b)')
	})

	it('moves a tab to an edge, and the emptied group goes', () => {
		const l = new DocLayout<string>({ open: ['a', 'b'] })
		const first = l.group.id
		const b = l.group.tabs.tabs[1].id
		const g = l.split(first, 'left', { tab: b })
		expect(shape(l.root)).toBe('row(b | a)')
		// Its only tab moved beside itself: nothing changes.
		const only = l.groupOf(g)!.tabs.tabs[0].id
		l.split(g, 'right', { tab: only })
		expect(shape(l.root)).toBe('row(b | a)')
		l.moveTab(only, first, 0)
		expect(shape(l.root)).toBe('b,a')
		expect(l.doc).toBe('b')
	})

	it('closing a group gives its room to the neighbor and opens the next group', () => {
		const l = new DocLayout<string>({ open: ['a'] })
		const a = l.group.id
		const b = l.split(a, 'right', { doc: 'b' })
		l.split(b, 'right', { doc: 'c' })
		l.focus(b)
		l.close(b, [l.groupOf(b)!.tabs.tabs[0].id])
		// b's half went to a, the neighbour before it.
		expect(shape(l.root)).toBe('row(a | c)')
		expect(l.root.kind === 'split' && l.root.sizes).toEqual([0.75, 0.25])
		expect(l.doc).toBe('c')
	})

	it('the last group stays when emptied', () => {
		const l = new DocLayout<string>({ open: ['a'] })
		l.close(l.group.id, [l.group.tabs.tabs[0].id])
		expect(l.groups).toHaveLength(1)
		expect(l.doc).toBeUndefined()
	})

	it('shows a document in two groups; jump goes to the tab used last', () => {
		const l = new DocLayout<string>({ open: ['a', 'x'] })
		const first = l.group.id
		const g2 = l.split(first, 'right', { doc: 'a' })
		l.focus(first)
		l.group.tabs.select(l.group.tabs.tabs[1].id)
		l.focus(g2)
		l.focus(first)
		expect(l.doc).toBe('x')
		expect(l.tabsOf('a').map((h) => h.group.id)).toEqual([g2, first])
		expect(l.jump('a')).toBe(true)
		expect(l.activeId).toBe(g2)
		expect(l.jump('nope')).toBe(false)
	})

	it('opens to the side: into the group on the right, else a new one', () => {
		const l = new DocLayout<string>({ open: ['a'] })
		const first = l.group.id
		const g2 = l.open('b', 'side')
		expect(shape(l.root)).toBe('row(a | b)')
		l.focus(first)
		expect(l.open('c', 'side')).toBe(g2)
		expect(shape(l.root)).toBe('row(a | b,c)')
	})

	it('finds neighbors across nested splits', () => {
		const l = new DocLayout<string>({ open: ['a'] })
		const a = l.group.id
		const b = l.split(a, 'right', { doc: 'b' })
		const c = l.split(b, 'down', { doc: 'c' })
		expect(l.neighbour(c, 'left')?.id).toBe(a)
		expect(l.neighbour(a, 'right')?.id).toBe(b)
		expect(l.neighbour(c, 'up')?.id).toBe(b)
		expect(l.neighbour(a, 'up')).toBeUndefined()
	})

	it('forgets a deleted document everywhere', () => {
		const l = new DocLayout<string>({ open: ['a', 'b'] })
		l.split(l.group.id, 'right', { doc: 'b' })
		l.forget('b')
		expect(shape(l.root)).toBe('a')
	})

	it('saves and restores the tree, dropping empty groups', () => {
		const l = new DocLayout<string>({ open: ['a'] })
		const b = l.split(l.group.id, 'right', { doc: 'b' })
		l.split(b, 'down', { doc: 'c' })
		const saved = l.save()
		expect(saved.active).toBe(2)
		const back = new DocLayout<string>(saved)
		expect(shape(back.root)).toBe('row(a | column(b | c))')
		expect(back.doc).toBe('c')
		const pruned = new DocLayout<string>({ root: { dir: 'row', sizes: [0.3, 0.7], children: [{ tabs: { open: [] } }, { tabs: { open: ['z'] } }] } })
		expect(shape(pruned.root)).toBe('z')
	})
})

describe('layout sizes', () => {
	const l = new DocLayout<string>({ open: ['a'] })
	const b = l.split(l.group.id, 'right', { doc: 'b' })
	l.split(b, 'down', { doc: 'c' })

	it('minSize adds along the split and takes the largest across it', () => {
		expect(minSize(l.root, 'row', { row: 300, column: 120 }, 1)).toBe(601)
		expect(minSize(l.root, 'column', { row: 300, column: 120 }, 1)).toBe(241)
	})

	it('resizePair moves one divider, keeping both sides at their least', () => {
		const r = (a: number[]) => a.map((x) => Math.round(x * 100) / 100)
		expect(r(resizePair([0.5, 0.5], 0, 0.1, [0.2, 0.2]))).toEqual([0.6, 0.4])
		expect(r(resizePair([0.5, 0.5], 0, 0.9, [0.2, 0.2]))).toEqual([0.8, 0.2])
		expect(r(resizePair([0.2, 0.3, 0.5], 1, -0.5, [0.1, 0.1, 0.1]))).toEqual([0.2, 0.1, 0.7])
	})
})
