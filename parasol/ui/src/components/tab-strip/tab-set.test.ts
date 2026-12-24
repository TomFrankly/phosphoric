import { describe, expect, it } from 'vitest'
import { TabSet } from './tab-set.svelte'

const docs = (set: TabSet<string>) => set.tabs.map((t) => t.doc)

describe('TabSet', () => {
	it('shows a document in the open tab, even when another tab shows it too', () => {
		const set = new TabSet<string>({ open: ['a', 'b'], active: 0 })
		set.open('c')
		expect(docs(set)).toEqual(['c', 'b'])
		expect(set.doc).toBe('c')
		set.open('b')
		expect(docs(set)).toEqual(['b', 'b'])
		expect(set.active).toBe(set.tabs[0].id)
	})

	it('opens a new tab after the open one, or behind it in the background', () => {
		const set = new TabSet<string>({ open: ['a', 'b'], active: 0 })
		set.open('c', 'new')
		expect(docs(set)).toEqual(['a', 'c', 'b'])
		expect(set.doc).toBe('c')
		set.open('a', 'background')
		expect(docs(set)).toEqual(['a', 'c', 'a', 'b'])
		expect(set.doc).toBe('c')
	})

	it('lists the tabs showing a document, used last first', () => {
		const set = new TabSet<string>({ open: ['a', 'b', 'a'], active: 1 })
		set.select(set.tabs[2].id)
		set.select(set.tabs[1].id)
		expect(set.tabsOf('a').map((t) => t.id)).toEqual([set.tabs[2].id, set.tabs[0].id])
	})

	it('never replaces a pinned tab, and new tabs go after the pinned ones', () => {
		const set = new TabSet<string>({ open: ['a', 'b'], pinned: 1, active: 0 })
		set.open('c')
		expect(docs(set)).toEqual(['a', 'c', 'b'])
		expect(set.tabs[0].pinned).toBe(true)
		set.select(set.tabs[0].id)
		set.open('a')
		expect(docs(set)).toEqual(['a', 'c', 'b'])
	})

	it('opens the first tab into an empty set', () => {
		const set = new TabSet<string>()
		set.open('a')
		expect(docs(set)).toEqual(['a'])
		expect(set.doc).toBe('a')
	})

	it('inserts at an index, kept after the pinned tabs', () => {
		const set = new TabSet<string>({ open: ['p', 'a'], pinned: 1, active: 1 })
		set.insert('x', 0)
		expect(docs(set)).toEqual(['p', 'x', 'a'])
		expect(set.doc).toBe('x')
		set.insert('y', 99, true)
		expect(docs(set)).toEqual(['p', 'x', 'a', 'y'])
		expect(set.doc).toBe('x')
	})

	it('closes, opening the neighbor; forgets a deleted document in every tab', () => {
		const set = new TabSet<string>({ open: ['a', 'b', 'c', 'b'], active: 1 })
		set.close([set.tabs[1].id])
		expect(set.doc).toBe('c')
		set.forget('b')
		expect(docs(set)).toEqual(['a', 'c'])
		expect(set.doc).toBe('c')
	})

	it('pins to the end of the pinned group and keeps moves inside groups', () => {
		const set = new TabSet<string>({ open: ['a', 'b', 'c'], pinned: 1 })
		set.pin(set.tabs[2].id, true)
		expect(docs(set)).toEqual(['a', 'c', 'b'])
		set.move(set.tabs[2].id, 0)
		expect(docs(set)).toEqual(['a', 'c', 'b'])
		set.pin(set.tabs[0].id, false)
		expect(docs(set)).toEqual(['c', 'a', 'b'])
	})

	it('saves and restores, duplicates and all', () => {
		const set = new TabSet<number>({ open: [2, 3, 1, 3], pinned: 1, active: 3 })
		expect(set.save()).toEqual({ open: [2, 3, 1, 3], pinned: 1, active: 3 })
		expect(set.tabs[0].pinned).toBe(true)
		expect(set.active).toBe(set.tabs[3].id)
	})
})
