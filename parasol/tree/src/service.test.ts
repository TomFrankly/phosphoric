import { describe, expect, it, vi } from 'vitest'
import { pagesService } from './service'
import { Tree, type TreeNode } from './tree'
import { ReactiveTree } from './tree.svelte'

function setup() {
	const tree = new Tree([
		{ id: 'home', parent: null, order: 'V', kind: 'page', title: 'Home', icon: 'lucide:house' },
		{ id: 'water', parent: 'home', order: 'V', kind: 'page', title: 'Water Lilies', body: 'doc-water' },
		{ id: 'stage', parent: 'water', order: 'V', kind: 'page', title: 'Water Lilies' },
		{ id: 'calla', parent: 'home', order: 'W', kind: 'page', title: 'Calla Lilies' },
		{ id: 'box', parent: null, order: 'W', kind: 'folder', title: 'Water studies' },
	])
	const open = vi.fn()
	const copyBody = vi.fn((from: string, to: string) => `copy-of-${from}-as-${to}`)
	const pages = pagesService(tree, { open, copyBody, rank: (p) => Number(p.id === 'stage') })
	return { tree, pages, open, copyBody }
}

describe('the pages service', () => {
	it('fits the editor’s PageSource: search, get and open', () => {
		const { pages, open } = setup()
		expect(pages.get('home')).toEqual({ id: 'home', title: 'Home', icon: 'lucide:house', kind: 'page', parent: null, trashed: false })
		expect(pages.get('nope')).toBeNull()
		// Exact matches first, then the app's rank; folders have no body, so they aren't pages to link.
		expect(pages.search('water').map((p) => p.id)).toEqual(['water', 'stage'])
		expect(pages.search('lilies', 1).map((p) => p.id)).toEqual(['water'])
		pages.open!('calla')
		expect(open).toHaveBeenCalledWith('calla')
		expect(pages.path('stage').map((p) => p.title)).toEqual(['Home', 'Water Lilies', 'Water Lilies'])
		expect(pages.children('home').map((p) => p.id)).toEqual(['water', 'calla'])
	})

	it('makes child pages where the block goes, and trashes and restores them', () => {
		const { pages, tree } = setup()
		const id = pages.create('home', { title: 'Irises', after: null })
		expect(tree.children('home').map((n) => n.title)).toEqual(['Irises', 'Water Lilies', 'Calla Lilies'])
		expect(tree.get(id)!.kind).toBe('page')
		pages.trash('water')
		expect(pages.get('stage')!.trashed).toBe(true)
		expect(pages.search('water')).toEqual([])
		pages.restore('water')
		expect(pages.get('stage')!.trashed).toBe(false)
	})

	it('moves pages and orders them as the editor places their blocks', () => {
		const { pages, tree } = setup()
		expect(pages.move('home', 'stage')).toBe(false)
		expect(pages.move('calla', 'water', { after: null })).toBe(true)
		expect(tree.children('water').map((n) => n.id)).toEqual(['calla', 'stage'])
		pages.place('water', ['stage', 'calla'])
		expect(tree.children('water').map((n) => n.id)).toEqual(['stage', 'calla'])
	})

	it('duplicates a page with what’s inside it, next to it, copying bodies through the app', () => {
		const { pages, tree, copyBody } = setup()
		const copy = pages.duplicate('water')!
		expect(tree.children('home').map((n) => n.id)).toEqual(['water', copy, 'calla'])
		expect(tree.children(copy).map((n) => n.title)).toEqual(['Water Lilies'])
		expect(copyBody).toHaveBeenCalledWith('water', copy)
		expect(tree.get(copy)!.body).toBe(`copy-of-water-as-${copy}`)
		expect(pages.duplicate('nope')).toBeNull()
	})

	it('tells a watcher when its page changes, including when a parent is trashed', () => {
		const { pages, tree } = setup()
		const fn = vi.fn()
		const stop = pages.watch('stage', fn)
		pages.rename('stage', 'Water Lilies (study)')
		expect(fn).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Water Lilies (study)' }))
		pages.rename('calla', 'Calla Lilies!')
		expect(fn).toHaveBeenCalledTimes(1)
		pages.trash('home')
		expect(fn).toHaveBeenLastCalledWith(expect.objectContaining({ trashed: true }))
		tree.purge('home')
		expect(fn).toHaveBeenLastCalledWith(null)
		stop()
		expect(fn).toHaveBeenCalledTimes(3)
	})

	it('tells a children watcher when the pages inside change, and only then', () => {
		const { pages, tree } = setup()
		const fn = vi.fn()
		const stop = pages.watchChildren('home', fn)
		const made = pages.create('home', { title: 'Irises', after: null })
		expect(fn).toHaveBeenLastCalledWith([expect.objectContaining({ id: made }), expect.objectContaining({ id: 'water' }), expect.objectContaining({ id: 'calla' })])
		pages.rename('stage', 'Deeper') // Not one of home's own.
		expect(fn).toHaveBeenCalledTimes(1)
		pages.rename('calla', 'Calla Lilies!')
		pages.trash('water')
		expect(fn).toHaveBeenLastCalledWith([expect.objectContaining({ id: made }), expect.objectContaining({ id: 'calla', title: 'Calla Lilies!' })])
		tree.move('calla', null)
		expect(fn).toHaveBeenCalledTimes(4)
		stop()
		pages.restore('water')
		expect(fn).toHaveBeenCalledTimes(4)
	})

	it('tells a children watcher of a record changed in place and inserted again', () => {
		const { pages, tree } = setup()
		const fn = vi.fn()
		pages.watchChildren('home', fn)
		const calla = tree.get('calla')!
		calla.title = 'Arum'
		tree.insert([calla])
		expect(fn).toHaveBeenLastCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'calla', title: 'Arum' })]))
		tree.insert([calla])
		expect(fn).toHaveBeenCalledTimes(1)
	})

	it('takes the icon from the app when it gives one', () => {
		const tree = new Tree([{ id: 'a', parent: null, order: 'V', kind: 'page', title: 'A', icon: 'lucide:file' }])
		expect(pagesService(tree, { icon: () => 'sprites/1.png' }).get('a')!.icon).toBe('sprites/1.png')
	})

	it('keeps an icon value as it is, and tells watchers when it changes', () => {
		const tree = new Tree<TreeNode>([{ id: 'a', parent: null, order: 'V', kind: 'page', title: 'A' }])
		const pages = pagesService(tree)
		const fn = vi.fn()
		pages.watch('a', fn)
		const icon = { type: 'icon', name: 'lucide:rocket', color: 'violet' }
		tree.update('a', { icon })
		expect(pages.get('a')!.icon).toEqual(icon)
		expect(fn).toHaveBeenLastCalledWith(expect.objectContaining({ icon }))
		tree.update('a', { icon: undefined })
		expect(pages.get('a')!.icon).toBeUndefined()
	})
})

describe('the reactive tree', () => {
	it('is a Tree whose version goes up on every change', () => {
		const t = new ReactiveTree([{ id: 'a', parent: null, order: 'V', kind: 'page', title: 'A' }])
		const v = t.version
		t.rename('a', 'B')
		expect(t.version).toBe(v + 1)
		expect(t.get('a')!.title).toBe('B')
		expect(pagesService(t).get('a')!.title).toBe('B')
	})
})
