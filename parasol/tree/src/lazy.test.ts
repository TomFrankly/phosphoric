// Loading one node at a time: a tree that holds only what's read, with the app's loader
// (fetch, fetchNode, search, hasChildren) answering the rest, now or later.
import { describe, expect, it, vi } from 'vitest'
import { pagesService } from './service'
import { Tree, type TreeNode } from './tree'

/**
 * The app's store: Home › Notes › Deep; a Tasks database with two views and 500 row pages, one of
 * them (Row 7) holding a sub-page.
 */
function server() {
	const all: TreeNode[] = [
		{ id: 'home', parent: null, order: 'a0', kind: 'page', title: 'Home' },
		{ id: 'notes', parent: 'home', order: 'a0', kind: 'page', title: 'Notes' },
		{ id: 'deep', parent: 'notes', order: 'a0', kind: 'page', title: 'Deep thoughts' },
		{ id: 'tasks', parent: null, order: 'a1', kind: 'database', title: 'Tasks' },
		{ id: 'table', parent: 'tasks', order: 'a0', kind: 'view', title: 'Table' },
		{ id: 'board', parent: 'tasks', order: 'a1', kind: 'view', title: 'Board' },
	]
	for (let i = 0; i < 500; i++) all.push({ id: `row${i}`, parent: 'tasks', order: `b${String(i).padStart(3, '0')}`, kind: 'page', title: `Row ${i}` })
	all.push({ id: 'sub', parent: 'row7', order: 'a0', kind: 'page', title: 'Row 7 notes' })
	const byId = new Map(all.map((n) => [n.id, n]))
	const kids = (parent: string | null, kinds?: string[]) => all.filter((n) => n.parent === parent && (!kinds || kinds.includes(n.kind)))
	return { all, byId, kids }
}

function lazy(opts: { async?: boolean } = {}) {
	const s = server()
	const later = <T>(v: T) => (opts.async ? Promise.resolve(v) : v)
	const fetch = vi.fn((parent: string | null, o: { kinds?: string[] }) => later(s.kids(parent, o.kinds)))
	const fetchNode = vi.fn((id: string) => later(s.byId.has(id) ? [s.byId.get(id)!] : []))
	const search = vi.fn((q: string, o: { limit: number }) => later(s.all.filter((n) => n.title.toLowerCase().includes(q.toLowerCase())).slice(0, o.limit)))
	const hasChildren = vi.fn((n: TreeNode, o: { listed?: boolean }) => s.kids(n.id, o.listed && n.kind === 'database' ? ['view'] : undefined).length > 0)
	const tree = new Tree<TreeNode>([], { fetch, fetchNode, search, hasChildren })
	return { tree, fetch, fetchNode, search, hasChildren, ...s }
}
const ids = (list: readonly TreeNode[]) => list.map((n) => n.id)
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('lazy children', () => {
	it('loads a level when it’s read, once', () => {
		const { tree, fetch } = lazy()
		expect(tree.size).toBe(0)
		expect(ids(tree.children(null))).toEqual(['home', 'tasks'])
		expect(ids(tree.children(null))).toEqual(['home', 'tasks'])
		expect(fetch).toHaveBeenCalledTimes(1)
		expect(tree.size).toBe(2)
	})

	it('a sidebar’s read of a database asks for its views only, never its row pages', () => {
		const { tree, fetch } = lazy()
		tree.children(null)
		expect(ids(tree.children('tasks', { listed: true }))).toEqual(['table', 'board'])
		expect(fetch).toHaveBeenLastCalledWith('tasks', { kinds: ['view'] })
		expect(tree.size).toBe(4)
		// A full read (a move, a duplicate) asks again, without the kinds.
		expect(tree.children('tasks')).toHaveLength(502)
		expect(fetch).toHaveBeenLastCalledWith('tasks', {})
		tree.children('tasks', { listed: true })
		expect(fetch).toHaveBeenCalledTimes(3)
	})

	it('hasChildren asks the app’s hint until the children are loaded', () => {
		const { tree, fetch, hasChildren } = lazy()
		tree.children(null)
		expect(tree.hasChildren('home', { listed: true })).toBe(true)
		expect(tree.hasChildren('tasks', { listed: true })).toBe(true)
		expect(fetch).toHaveBeenCalledTimes(1)
		expect(tree.isFetched('home')).toBe(false)
		tree.children('home')
		hasChildren.mockClear()
		expect(tree.hasChildren('home')).toBe(true)
		expect(hasChildren).not.toHaveBeenCalled()
	})

	it('takes what the loader adds later, as a load event', async () => {
		const { tree } = lazy({ async: true })
		const events: string[] = []
		tree.subscribe((e) => events.push(`${e.type}:${e.ids.join(',')}`))
		expect(tree.children(null)).toEqual([])
		await tick()
		expect(ids(tree.children(null))).toEqual(['home', 'tasks'])
		expect(events).toEqual(['load:home,tasks'])
	})

	it('asks again after a loader fails', async () => {
		const fetch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([{ id: 'a', parent: null, order: 'a0', kind: 'page', title: 'A' }])
		const tree = new Tree([], { fetch })
		tree.children(null)
		await tick()
		tree.children(null)
		await tick()
		expect(ids(tree.children(null))).toEqual(['a'])
		expect(fetch).toHaveBeenCalledTimes(2)
	})

	it('keeps its own copy of a node the loader sends again', () => {
		const { tree } = lazy()
		tree.children(null)
		tree.rename('home', 'Start')
		tree.children('home')
		tree.get('home')
		expect(tree.get('home')!.title).toBe('Start')
	})
})

describe('one node at a time', () => {
	it('get loads a node by id, and path loads its parents, nothing else', () => {
		const { tree, fetch, fetchNode } = lazy()
		expect(tree.get('sub')?.title).toBe('Row 7 notes')
		expect(tree.path('sub').map((n) => n.title)).toEqual(['Tasks', 'Row 7', 'Row 7 notes'])
		expect(fetch).not.toHaveBeenCalled()
		expect(tree.size).toBe(3)
		// Asked once: a missing node isn't asked for on every read.
		expect(tree.get('gone')).toBeUndefined()
		tree.get('gone')
		expect(fetchNode.mock.calls.filter(([id]) => id === 'gone')).toHaveLength(1)
		// has() never asks.
		expect(tree.has('home')).toBe(false)
	})

	it('a later answer arrives as a load event, and the path fills in', async () => {
		const { tree } = lazy({ async: true })
		expect(tree.get('deep')).toBeUndefined()
		await tick()
		// Each read asks for the next parent up; a reactive UI reads again on each load event.
		expect(tree.path('deep').map((n) => n.id)).toEqual(['deep'])
		await tick()
		expect(tree.path('deep').map((n) => n.id)).toEqual(['notes', 'deep'])
		await tick()
		expect(tree.path('deep').map((n) => n.id)).toEqual(['home', 'notes', 'deep'])
	})

	it('moves and makes pages under a node it loaded on its own', () => {
		const { tree } = lazy()
		expect(tree.move('deep', 'home', { after: null })).toBe(true)
		expect(ids(tree.children('home'))).toEqual(['deep', 'notes'])
		const made = tree.create({ kind: 'page', title: 'New' }, { parent: 'row7' })
		expect(ids(tree.children('row7'))).toEqual(['sub', made.id])
	})

	it('events from a loader asked during a read wait for a microtask', async () => {
		const { tree } = lazy()
		const fn = vi.fn()
		tree.subscribe(fn)
		tree.get('home')
		expect(fn).not.toHaveBeenCalled()
		await Promise.resolve()
		expect(fn).toHaveBeenCalledWith({ type: 'load', ids: ['home'] })
	})
})

describe('search beyond what’s loaded', () => {
	it('asks the loader, adds what it finds, and merges it with loaded matches', () => {
		const { tree, search } = lazy()
		tree.children(null)
		const local = tree.create({ kind: 'page', title: 'Deep end' }, { parent: 'home' })
		const found = tree.search('deep')
		expect(ids(found).sort()).toEqual(['deep', local.id].sort())
		expect(search).toHaveBeenCalledWith('deep', { limit: 20 })
		expect(tree.has('deep')).toBe(true)
		expect(tree.path('deep').map((n) => n.id)).toEqual(['home', 'notes', 'deep'])
	})

	it('falls back to the loaded nodes when there is no loader', () => {
		const tree = new Tree<TreeNode>([
			{ id: 'a', parent: null, order: 'a0', kind: 'page', title: 'Water Lilies' },
			{ id: 'b', parent: 'a', order: 'a0', kind: 'page', title: 'Water Lilies' },
			{ id: 'c', parent: null, order: 'a1', kind: 'page', title: 'Calla Lilies' },
			{ id: 'd', parent: null, order: 'a2', kind: 'page', title: 'Waterloo Bridge', trashed: 5 },
		])
		expect(ids(tree.search('water', { rank: (n) => Number(n.id === 'a') }))).toEqual(['b', 'a'])
		expect(ids(tree.search('lilies', { limit: 1 }))).toEqual(['a'])
		expect(ids(tree.search('water', { trashed: true }))).toContain('d')
		expect(ids(tree.search('water', { filter: (n) => n.id !== 'b' }))).toEqual(['a'])
	})

	it('keeps the loader’s matches on other things than the title, after the title matches', () => {
		const tree = new Tree<TreeNode>([{ id: 'x', parent: null, order: 'a0', kind: 'page', title: 'Gardening' }], {
			search: () => [{ id: 'y', parent: null, order: 'a1', kind: 'page', title: 'Weekend' }],
		})
		expect(ids(tree.search('garden'))).toEqual(['x', 'y'])
	})

	it('a filter or a rank that loads pages is asked about each match there was, once, in order', () => {
		const make = () => {
			const store: TreeNode[] = ['a', 'b', 'c'].map((id, i): TreeNode => ({ id, parent: null, order: `a${i}`, kind: 'page', title: `Page ${id}` }))
			// Every page has one inside it, for ever.
			const fetch = vi.fn((parent: string | null): TreeNode[] => (parent === null ? store : [{ id: `${parent}1`, parent, order: 'a0', kind: 'page', title: 'Page inside' }]))
			const tree = new Tree<TreeNode>([], { fetch })
			tree.children(null)
			fetch.mockClear()
			return { tree, fetch, asked: () => fetch.mock.calls.map(([parent]) => parent) }
		}
		for (const query of ['', 'page']) {
			for (const limit of [1, 20]) {
				const { tree, asked } = make()
				expect(ids(tree.search(query, { limit, filter: (n) => tree.hasChildren(n.id) }))).toEqual(['a', 'b', 'c'].slice(0, limit))
				expect(asked()).toEqual(['a', 'b', 'c'])
				expect(tree.size).toBe(6)
			}
			const { tree, asked } = make()
			expect(ids(tree.search(query, { limit: 1, rank: (n) => -tree.children(n.id)[0].id.charCodeAt(0) }))).toEqual(['c'])
			expect(asked()).toEqual(['a', 'b', 'c'])
		}
	})

	it('a search follows what its filter changes', () => {
		const page = (id: string, parent: string | null) => ({ id, parent, order: 'V', kind: 'page', title: id })
		// The filter loads the page the others are in, and it's in the trash.
		const lost = new Tree<TreeNode>([page('x', 'm'), page('y', 'm'), page('m', 'top')], { fetch: () => [{ ...page('top', null), trashed: 1 }] })
		expect(ids(lost.search('', { filter: (n) => n.id !== 'y' || lost.children(null).length === 0 }))).toEqual(['x'])
		const tree = new Tree<TreeNode>([page('a', null), page('b', null)])
		let made = 0
		expect(ids(tree.search('', { filter: () => (tree.create({ kind: 'page', id: `new${made++}` }), true) }))).toEqual(['a', 'b'])
		expect(made).toBe(2)
	})

	it('a later answer is found by the next search', async () => {
		const { tree } = lazy({ async: true })
		expect(tree.search('row 7 notes')).toEqual([])
		await tick()
		await tick()
		await tick()
		expect(ids(tree.search('row 7 notes'))).toEqual(['sub'])
	})

	it('the pages service searches through the loader', () => {
		const { tree } = lazy()
		const pages = pagesService(tree)
		expect(pages.search('row 7').map((p) => p.id)).toEqual(['row7', 'row70', 'row71', 'row72', 'row73', 'row74', 'row75', 'row76', 'row77', 'row78', 'row79', 'sub'])
		expect(pages.path('sub').map((p) => p.title)).toEqual(['Tasks', 'Row 7', 'Row 7 notes'])
		// A database has no body, so it isn't a page to link.
		expect(pages.search('tasks')).toEqual([])
	})
})
