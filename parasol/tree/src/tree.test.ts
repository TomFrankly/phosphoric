import { describe, expect, it, vi } from 'vitest'
import { Kinds } from './kinds'
import { Tree, type TreeEvent, type TreeNode } from './tree'

let clock = 1000
const make = () => {
	let n = 0
	return new Tree<TreeNode>([], { newId: () => `n${++n}`, now: () => ++clock })
}
const titles = (t: Tree, parent: string | null, trashed = false) => t.children(parent, { trashed }).map((n) => n.title)

/** Home › (A, B, C); Archive at the top level too. */
function sample() {
	const t = make()
	t.create({ id: 'home', kind: 'page', title: 'Home' })
	t.create({ id: 'archive', kind: 'folder', title: 'Archive' })
	for (const x of ['A', 'B', 'C']) t.create({ id: x.toLowerCase(), kind: 'page', title: x }, { parent: 'home' })
	return t
}

describe('making and reading', () => {
	it('appends in order, and places first, after and before a sibling', () => {
		const t = sample()
		expect(titles(t, 'home')).toEqual(['A', 'B', 'C'])
		t.create({ kind: 'page', title: 'First' }, { parent: 'home', after: null })
		t.create({ kind: 'page', title: 'A½' }, { parent: 'home', after: 'a' })
		t.create({ kind: 'page', title: 'B-' }, { parent: 'home', before: 'b' })
		t.create({ kind: 'page', title: 'At 1' }, { parent: 'home', index: 1 })
		expect(titles(t, 'home')).toEqual(['First', 'At 1', 'A', 'A½', 'B-', 'B', 'C'])
		expect(titles(t, null)).toEqual(['Home', 'Archive'])
	})

	it('gives the path from the top, and descendants depth first', () => {
		const t = sample()
		t.create({ id: 'deep', kind: 'page', title: 'Deep' }, { parent: 'b' })
		expect(t.path('deep').map((n) => n.id)).toEqual(['home', 'b', 'deep'])
		expect(t.path('nope')).toEqual([])
		expect(t.descendants('home').map((n) => n.id)).toEqual(['a', 'b', 'deep', 'c'])
		expect(t.hasChildren('b')).toBe(true)
	})

	it('refuses a duplicate id, a missing parent and a kind the parent can’t hold', () => {
		const t = sample()
		expect(() => t.create({ id: 'a', kind: 'page' })).toThrow()
		expect(() => t.create({ kind: 'page' }, { parent: 'ghost' })).toThrow()
		t.create({ id: 'doc', kind: 'doc', title: 'Doc' })
		expect(() => t.create({ kind: 'page' }, { parent: 'doc' })).toThrow(/can't hold/)
		expect(() => t.create({ kind: 'view' })).toThrow(/top level/)
	})

	it('keeps an app’s own fields, and never changes a record in place', () => {
		type Mine = TreeNode & { colour?: string }
		const t = new Tree<Mine>([{ id: 'x', parent: null, order: 'V', kind: 'page', title: 'X', colour: 'red' }])
		const before = t.get('x')!
		t.rename('x', 'Y')
		expect(t.get('x')).toMatchObject({ title: 'Y', colour: 'red' })
		expect(t.get('x')).not.toBe(before)
		expect(before.title).toBe('X')
		t.update('x', { colour: 'blue', icon: '🐸' })
		expect(t.get('x')).toMatchObject({ colour: 'blue', icon: '🐸', order: 'V' })
	})

	it('update can’t move or trash a node', () => {
		const t = sample()
		t.update('a', { parent: 'archive', order: '0', trashed: 5 } as never)
		expect(t.get('a')).toMatchObject({ parent: 'home' })
		expect(t.get('a')!.trashed).toBeUndefined()
		expect(t.get('a')!.order).not.toBe('0')
	})
})

describe('moving', () => {
	it('moves into another parent, touching one node', () => {
		const t = sample()
		const events: TreeEvent[] = []
		t.subscribe((e) => events.push(e))
		const others = ['b', 'c'].map((id) => t.get(id))
		expect(t.move('a', 'archive')).toBe(true)
		expect(titles(t, 'home')).toEqual(['B', 'C'])
		expect(titles(t, 'archive')).toEqual(['A'])
		expect(['b', 'c'].map((id) => t.get(id))).toEqual(others)
		expect(events).toEqual([{ type: 'move', ids: ['a'] }])
	})

	it('reorders among siblings', () => {
		const t = sample()
		t.reorder('c', { after: null })
		expect(titles(t, 'home')).toEqual(['C', 'A', 'B'])
		t.reorder('c', { before: null })
		expect(titles(t, 'home')).toEqual(['A', 'B', 'C'])
		t.reorder('a', { after: 'b' })
		expect(titles(t, 'home')).toEqual(['B', 'A', 'C'])
	})

	it('won’t move a node into itself or below itself', () => {
		const t = sample()
		t.create({ id: 'deep', kind: 'page' }, { parent: 'b' })
		expect(t.canMove('home', 'deep')).toMatch(/inside itself/)
		expect(t.move('home', 'deep')).toBe(false)
		expect(t.move('b', 'b')).toBe(false)
		expect(t.get('home')!.parent).toBeNull()
		expect(t.move('b', null)).toBe(true)
	})

	it('asks the kinds: views only in databases, databases hold views and pages', () => {
		const t = sample()
		t.create({ id: 'db', kind: 'database', title: 'Tasks', source: 'tasks' })
		t.create({ id: 'table', kind: 'view', title: 'Table' }, { parent: 'db' })
		t.create({ id: 'row', kind: 'page', title: 'A row' }, { parent: 'db' })
		expect(t.move('table', 'home')).toBe(false)
		expect(t.move('archive', 'db')).toBe(false)
		// The sidebar lists a database's views; its rows' pages are reached through its source.
		expect(t.children('db', { listed: true }).map((n) => n.id)).toEqual(['table'])
		expect(t.children('db').map((n) => n.id)).toEqual(['table', 'row'])
	})

	it('lets an app add kinds and rules, and allows kinds it doesn’t know', () => {
		const kinds = new Kinds().add({ id: 'deck', body: false, children: ['slide'] }).add({ id: 'slide', body: true, children: false, parents: ['deck'] })
		const t = new Tree([], { kinds })
		t.create({ id: 'd', kind: 'deck' })
		t.create({ id: 's', kind: 'slide' }, { parent: 'd' })
		expect(() => t.create({ kind: 'page' }, { parent: 'd' })).toThrow()
		t.create({ id: 'w', kind: 'whatever' })
		t.create({ id: 'w2', kind: 'page' }, { parent: 'w' })
		expect(kinds.hasBody('whatever')).toBe(true)
		expect(kinds.holdsChildren('slide')).toBe(false)
	})

	it('arrange orders children like the page blocks in a body, moving as few as it can', () => {
		const t = sample()
		t.create({ id: 'd', kind: 'page', title: 'D' }, { parent: 'home' })
		t.create({ id: 'x', kind: 'page', title: 'X' }, { parent: 'archive' })
		const changed = t.arrange('home', ['b', 'c', 'x', 'd', 'a'])
		expect(titles(t, 'home')).toEqual(['B', 'C', 'X', 'D', 'A'])
		expect(changed.sort()).toEqual(['a', 'x'])
		expect(t.arrange('home', ['b', 'c', 'x', 'd', 'a'])).toEqual([])
		expect(t.arrange('home', ['home', 'ghost'])).toEqual([])
	})
})

describe('the trash', () => {
	it('trashes a branch, and restore puts it back in its place', () => {
		const t = sample()
		t.create({ id: 'deep', kind: 'page', title: 'Deep' }, { parent: 'b' })
		const events: TreeEvent[] = []
		t.subscribe((e) => events.push(e))
		t.trash('b')
		expect(titles(t, 'home')).toEqual(['A', 'C'])
		expect(titles(t, 'home', true)).toEqual(['A', 'B', 'C'])
		expect(t.isTrashed('deep')).toBe(true)
		expect(t.get('deep')!.trashed).toBeUndefined()
		expect(t.trashed().map((n) => n.id)).toEqual(['b'])
		expect(events.at(-1)).toEqual({ type: 'trash', ids: ['b', 'deep'] })
		// A page made between its neighbours while it's away doesn't take its place.
		t.create({ kind: 'page', title: 'New' }, { parent: 'home', after: 'a' })
		expect(t.restore('b')).toBe(true)
		expect(titles(t, 'home')).toEqual(['A', 'New', 'B', 'C'])
		expect(t.isTrashed('deep')).toBe(false)
		expect(t.restore('b')).toBe(false)
	})

	it('restores to the top level when its parent is in the trash or gone, and won’t move into the trash', () => {
		const t = sample()
		t.trash('a')
		t.trash('home')
		t.restore('a')
		expect(t.get('a')!.parent).toBeNull()
		expect(t.move('archive', 'home')).toBe(false)
		expect(() => t.create({ kind: 'page' }, { parent: 'home' })).toThrow()
	})

	it('purge deletes a branch for good', () => {
		const t = sample()
		expect(t.purge('home')).toBe(true)
		expect(t.size).toBe(1)
		expect(t.get('a')).toBeUndefined()
		expect(t.purge('home')).toBe(false)
	})

	it('lists the trash latest first', () => {
		const t = sample()
		t.trash('a')
		t.trash('c')
		expect(t.trashed().map((n) => n.id)).toEqual(['c', 'a'])
	})
})

describe('loading', () => {
	it('makes keys for nodes that have none, in the list’s order, after the ones they have', () => {
		const t = new Tree([
			{ id: 'p', parent: null, order: 'V', kind: 'page', title: 'P' },
			{ id: 'k2', parent: 'p', order: '', kind: 'page', title: 'second' },
			{ id: 'k1', parent: 'p', order: 'V', kind: 'page', title: 'first' },
			{ id: 'k3', parent: 'p', order: undefined as never, kind: 'page', title: 'third' },
		])
		expect(titles(t, 'p')).toEqual(['first', 'second', 'third'])
	})

	it('sorts ties by id, and re-keys them the first time something is placed among them', () => {
		const t = new Tree(['b', 'a', 'c'].map((id): TreeNode => ({ id, parent: null, order: 'V', kind: 'page', title: id })))
		expect(titles(t, null)).toEqual(['a', 'b', 'c'])
		t.create({ id: 'z', kind: 'page', title: 'z' }, { after: 'a' })
		expect(titles(t, null)).toEqual(['a', 'z', 'b', 'c'])
		expect(new Set(t.all().map((n) => n.order)).size).toBe(4)
	})

	it('asks for lazy children once per parent, and takes them with insert', () => {
		const fetch = vi.fn((parent: string | null) => {
			if (parent === 'p') t.insert([{ id: 'kid', parent: 'p', order: 'V', kind: 'page', title: 'Kid' }])
		})
		const t: Tree = new Tree([{ id: 'p', parent: null, order: 'V', kind: 'page', title: 'P' }], { fetch })
		expect(titles(t, 'p')).toEqual(['Kid'])
		expect(titles(t, 'p')).toEqual(['Kid'])
		expect(fetch).toHaveBeenCalledTimes(1)
	})

	it('stops telling a listener once it unsubscribes', () => {
		const t = sample()
		const fn = vi.fn()
		const stop = t.subscribe(fn)
		t.rename('a', 'A!')
		stop()
		t.rename('a', 'A?')
		expect(fn).toHaveBeenCalledTimes(1)
	})
})
