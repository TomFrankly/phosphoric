import { describe, expect, it } from 'vitest'
import { flattenTree, Kinds, pagesService, titleMatch, Tree, treeRows, type Place, type TreeNode } from './index'

/** The same numbers every run. */
function random(seed: number) {
	const next = () => {
		seed = (seed + 0x6d2b79f5) | 0
		let t = Math.imul(seed ^ (seed >>> 15), seed | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
	const int = (n: number) => Math.floor(next() * n)
	return { int, pick: <T>(list: readonly T[]): T => list[int(list.length)], chance: (p: number) => next() < p }
}

// What the tree keeps between changes (each parent's children in order), against the same answers
// worked out from its records alone.
const byKey = (a: TreeNode, b: TreeNode) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
function plainly(tree: Tree) {
	const all = tree.all()
	const node = (id: string | null) => all.find((n) => n.id === id)
	const up = (id: string) => {
		const out: TreeNode[] = []
		for (let n = node(id); n && !out.includes(n); n = node(n.parent)) out.unshift(n)
		return out
	}
	const isTrashed = (id: string) => up(id).some((n) => n.trashed !== undefined)
	return {
		children: (parent: string | null, o: { trashed?: boolean; listed?: boolean } = {}) =>
			all.filter((n) => n.parent === parent && (o.trashed || !n.trashed) && (!o.listed || tree.kinds.listed(node(parent)?.kind ?? null, n.kind))).sort(byKey),
		trashed: () => all.filter((n) => n.trashed !== undefined).sort((a, b) => b.trashed! - a.trashed!),
		path: up,
		isTrashed,
		search: (q: string, o: { limit?: number; rank?: (n: TreeNode) => number; filter?: (n: TreeNode) => boolean } = {}) =>
			all
				.filter((n) => titleMatch(n.title, q) >= 0 && (!o.filter || o.filter(n)) && !isTrashed(n.id))
				.sort((a, b) => titleMatch(a.title, q) - titleMatch(b.title, q) || (o.rank ? o.rank(a) - o.rank(b) : 0))
				.slice(0, o.limit ?? 20),
	}
}
const TITLES = ['Tides', 'tides', 'Note 1', 'note 12', 'Note 2', 'İzmir', '', 'Atlas of tides', 'Éire', '👩‍👧 notes']
const QUERIES = ['', 't', 'ti', 'tides', 'n', 'no', 'note 1', 'note 12', 'zz', ' Note ']

describe('what the tree keeps', () => {
	it.each([1, 2, 3, 4, 5, 6])('answers as its records do after any change (seed %i)', (seed) => {
		const { int, pick, chance } = random(seed)
		const ids = Array.from({ length: 40 }, (_, i) => (i === 7 ? 'constructor' : `n${i}`))
		const node = (id: string, i = 40): TreeNode => ({ id, kind: pick(['page', 'folder', 'database', 'view', 'page']), title: pick(TITLES), parent: i && chance(0.8) ? ids[int(Math.min(i, 40))] : null, order: pick(['V', 'V', 'W', 'Wk', 'Z', 'a3', 'x', '']) })
		let clock = 0
		const tree = new Tree(ids.map(node), { now: () => (chance(0.3) ? clock : ++clock) })
		const held: { list: readonly TreeNode[]; was: TreeNode[] }[] = []
		for (let step = 0; step < 150; step++) {
			const id = pick(ids)
			const to = chance(0.2) ? null : pick(ids)
			const place = pick<Place>([{}, { after: null }, { after: pick(ids) }, { before: pick(ids) }, { index: 1 }])
			const op = int(12)
			if (op < 3) tree.move(id, to, place)
			else if (op === 3) tree.rename(id, pick(TITLES))
			else if (op === 4) tree.trash(id)
			else if (op === 5) tree.restore(tree.trashed()[0]?.id ?? id)
			else if (op === 6) tree.insert(Array.from({ length: 1 + int(8) }, () => node(pick(ids))))
			else if (op === 7) tree.arrange(to, Array.from({ length: 6 }, () => pick(ids)))
			else if (op === 8 && chance(0.3)) tree.remove([id])
			else if (op === 9 && chance(0.1)) tree.purge(id)
			else if (op > 9 && tree.has(id)) {
				// An app changes a record where it is, and tells nobody.
				const n = tree.get(id)!
				const what = int(3)
				if (what === 0) n.title = pick(TITLES)
				else if (what === 1) n.kind = pick(['page', 'folder', 'view'])
				else if (n.trashed === undefined) n.trashed = 1 + int(5)
				else delete n.trashed
			}
			if (chance(0.4)) continue
			const plain = plainly(tree)
			for (let i = 0; i < 12; i++) {
				const parent = chance(0.2) ? null : pick(ids)
				const o = pick([{}, { trashed: true }, { listed: true }, { trashed: true, listed: true }])
				const list = tree.children(parent, o)
				expect(list).toEqual(plain.children(parent, o))
				// What the caller does with its list stays with the caller.
				const mine = list as TreeNode[]
				if (!o.trashed && chance(0.3)) mine.reverse().splice(0, 1)
				held.push({ list, was: [...list] })
			}
			expect(tree.trashed()).toEqual(plain.trashed())
			expect(tree.path(id)).toEqual(plain.path(id))
			for (let i = 0; i < 3; i++) {
				const q = pick(QUERIES)
				const o = pick([{}, { limit: 3 }, { rank: (n: TreeNode) => n.title.length % 4, limit: 5 }, { filter: (n: TreeNode) => n.kind === 'page' }])
				expect(tree.search(q, o)).toEqual(plain.search(q, o))
			}
		}
		// A list handed out is the caller's: later changes make a new one.
		for (const h of held) expect(h.list.map((n) => n.id)).toEqual(h.was.map((n) => n.id))
	})

	it('puts a node where it was asked to, among siblings that share a key and among many', () => {
		const { int } = random(9)
		const tree = new Tree(Array.from({ length: 300 }, (_, i): TreeNode => ({ id: `n${i}`, kind: 'page', title: '', parent: null, order: i < 5 ? 'V' : '' })))
		for (let i = 0; i < 200; i++) {
			const [id, by] = [`n${int(300)}`, `n${int(300)}`]
			if (id === by) continue
			const way = int(3)
			tree.move(id, null, way === 0 ? { after: by } : way === 1 ? { before: by } : { index: int(300) })
			const list = tree.children(null).map((n) => n.id)
			expect(list).toHaveLength(300)
			if (way < 2) expect(list.indexOf(id) - list.indexOf(by)).toBe(way === 0 ? 1 : -1)
		}
	})

	it('sorts a record changed in place again once it is inserted', () => {
		const { int, pick, chance } = random(12)
		const ids = Array.from({ length: 12 }, (_, i) => `n${i}`)
		const tree = new Tree(ids.map((id, i): TreeNode => ({ id, kind: 'page', title: id, parent: i > 2 && chance(0.4) ? pick(['n0', 'n1']) : null, order: `a${i % 10}` })))
		for (let step = 0; step < 300; step++) {
			for (const p of [null, 'n0', 'n1']) tree.children(p)
			const n = tree.get(pick(ids))!
			if (chance(0.5)) n.order = `a${int(10)}`
			else if (n.trashed !== undefined) delete n.trashed
			else n.trashed = step
			tree.insert([n])
			const plain = plainly(tree)
			for (const p of [null, 'n0', 'n1']) expect(tree.children(p)).toEqual(plain.children(p))
			expect(tree.trashed()).toEqual(plain.trashed())
		}
	})

	it('holds the very record it was given, so an app can go on changing it', () => {
		const n = (id: string, more: object = {}) => ({ id, parent: null, order: `V${id}`, kind: 'page', title: id, ...more }) as TreeNode
		const tree = new Tree([n('a'), n('b')])
		const told: string[][] = []
		tree.subscribe((e) => told.push([e.type, ...e.ids]))
		for (let i = 0; i < 3; i++) {
			const mine = n('a')
			tree.insert([mine])
			expect(tree.get('a')).toBe(mine)
			mine.title = 'Mine'
			mine.trashed = 5
			expect(tree.children(null).map((x) => x.id)).toEqual(['b'])
			expect(tree.trashed()).toEqual([mine])
			expect(tree.search('mine', { trashed: true })).toEqual([mine])
		}
		expect(told).toEqual([['load', 'a'], ['load', 'a'], ['load', 'a']])
		// Even one whose fields can't be read: nobody asked.
		const odd = Object.defineProperty(n('b'), 'body', { enumerable: true, get: () => { throw new Error('no') } })
		tree.insert([odd])
		tree.insert([odd])
		expect(tree.get('b')).toBe(odd)
	})

	it("gives a list that's the caller's own", () => {
		const tree = new Tree(['a', 'b', 'c'].map((id): TreeNode => ({ id, parent: null, order: `V${id}`, kind: 'page', title: id })))
		for (const o of [{}, { listed: true }, { listed: true, trashed: true }]) (tree.children(null, o) as TreeNode[]).reverse().pop()
		expect(tree.children(null).map((n) => n.id)).toEqual(['a', 'b', 'c'])
		tree.create({ id: 'd', kind: 'page' })
		tree.create({ id: 'ab', kind: 'page' }, { after: 'a' })
		expect(tree.children(null).map((n) => n.id)).toEqual(['a', 'ab', 'b', 'c', 'd'])
		// With the trash it's the tree's list, put right by the next change.
		;(tree.children(null, { trashed: true }) as TreeNode[]).reverse()
		tree.rename('a', 'A')
		expect(tree.children(null).map((n) => n.id)).toEqual(['a', 'ab', 'b', 'c', 'd'])
	})

	it('finds a record whose parent was changed where it is once it comes back', () => {
		const n = (id: string, parent: string | null) => ({ id, parent, order: `V${id}`, kind: 'page', title: id }) as TreeNode
		const tree = new Tree([n('a', null), n('b', null), n('x', 'a'), n('y', 'a'), n('z', 'b')])
		const names = (parent: string) => tree.children(parent).map((x) => x.id).join('')
		expect(names('a') + names('b')).toBe('xyz')
		const x = tree.get('x')!
		x.parent = 'b'
		tree.insert([x])
		expect(names('b')).toBe('xz')
		tree.rename('z', 'Z')
		tree.move('y', 'b')
		expect(names('b')).toBe('xzy')
	})

	it("follows a kind's list of what it shows when that changes", () => {
		const tree = new Tree([
			{ id: 'db', parent: null, order: 'V', kind: 'database', title: '' },
			{ id: 'v', parent: 'db', order: 'V', kind: 'view', title: '' },
			{ id: 'p', parent: 'db', order: 'W', kind: 'page', title: '' },
		])
		const listed = () => tree.children('db', { listed: true }).map((n) => n.id)
		expect(listed()).toEqual(['v'])
		tree.kinds.add({ id: 'database', children: true, listed: ['page', 'view'] })
		expect(listed()).toEqual(['v', 'p'])
		class Own extends Kinds {
			listed() {
				return false
			}
		}
		expect(new Tree(tree.all(), { kinds: new Own() }).children('db', { listed: true })).toEqual([])
	})

	it('puts a change in its place, sorting nothing', () => {
		let read = 0
		const counted = (id: string, parent: string | null, order: string) => ({ id, parent, kind: 'page', title: id, get order() { return read++, order } })
		const tree = new Tree(Array.from({ length: 5000 }, (_, i) => counted(`n${i}`, i % 2 ? 'n0' : null, `V${String.fromCharCode(65 + (i % 26))}${i}1`)))
		tree.children(null)
		tree.children('n0')
		const cost = (change: () => void) => {
			read = 0
			change()
			tree.children(null)
			tree.children('n0')
			return read
		}
		// Each key is looked at once, to see that it's still the one that put the list in order: no sorting.
		expect(cost(() => tree.rename('n42', 'x'))).toBeLessThan(2600)
		expect(cost(() => tree.move('n44', 'n0'))).toBeLessThan(7800)
		expect(cost(() => tree.rename('n0', 'x'))).toBeLessThan(2600)
		expect(cost(() => {})).toBe(0)
	})
})

describe('the pages service', () => {
	it("says whether each page is in the trash, whatever it's in", () => {
		const n = (id: string, parent: string | null, trashed?: number) => ({ id, parent, order: 'V', kind: 'page', title: id, ...(trashed !== undefined && { trashed }) })
		const tree = new Tree([n('a', null), n('b', 'a', 1), n('c', 'b'), n('d', 'c'), n('x', 'y'), n('y', 'x', 2)])
		const pages = pagesService(tree)
		const trashed = (list: { id: string; trashed: boolean }[]) => list.map((p) => `${p.id}${p.trashed ? '!' : ''}`).join(' ')
		expect(trashed(pages.path('d'))).toBe('a b! c! d!')
		expect(trashed(pages.children('b'))).toBe('c!')
		// Parents in a circle are inside one another.
		expect(trashed(pages.path('x'))).toBe('y! x!')
		tree.restore('b')
		expect(trashed(pages.path('d'))).toBe('a b c d')
	})

	it("tells a page's children only when one of them differs, and asks for an app's own icons each time", () => {
		const n = (id: string, parent: string | null): TreeNode => ({ id, parent, order: `V${id}`, kind: 'page', title: id })
		const tree = new Tree([n('a', null), n('b', null), n('a1', 'a'), n('a2', 'a')])
		const told: string[] = []
		let icon = '📄'
		const say = (who: string) => (list: { id: string; title: string; icon?: unknown }[]) => {
			told.push(`${who} ${list.map((p) => `${p.title}${p.icon ?? ''}`).join(',')}`)
		}
		pagesService(tree).watchChildren('a', say('own'))
		pagesService(tree, { icon: () => icon }).watchChildren('a', say('app'))
		tree.rename('b', 'x')
		tree.update('a1', { body: 'text' })
		expect(told).toEqual([])
		tree.update('a1', { icon: '🐚' })
		tree.rename('a2', 'z')
		icon = '📕'
		tree.rename('b', 'y')
		expect(told).toEqual(['own a1🐚,a2', 'own a1🐚,z', 'app a1📄,z📄', 'app a1📕,z📕'])
		// One changed where it is, and told of by any change after that.
		tree.get('a2')!.title = 'here'
		tree.rename('b', 'x')
		expect(told.slice(4)).toEqual(['own a1🐚,here', 'app a1📕,here📕'])
	})
})

describe('flat rows', () => {
	it("are the tree's own", () => {
		const tree = new Tree(Array.from({ length: 60 }, (_, i) => ({ id: `n${i}`, kind: 'page', title: '', parent: i < 5 ? null : `n${i % 5}`, order: `V${String.fromCharCode(65 + (i % 26))}` })))
		const open = (id: string) => Number(id.slice(1)) % 2 === 0
		const plain = plainly(tree)
		const slow = flattenTree(plain.children(null), { key: (n) => n.id, children: (n) => plain.children(n.id), expanded: (n) => open(n.id) })
		expect(treeRows(tree, open)).toEqual(slow)
	})
})

it('gives a level new keys when a record was changed in place to share one', () => {
	const node = (id: string, order: string) => ({ id, parent: null, order, kind: 'page', title: id }) as TreeNode
	const tree = new Tree([node('a', 'F'), node('b', 'V'), node('c', 'k')])
	tree.children(null)
	const b = tree.get('b')!
	;(b as { order: string }).order = 'k'
	tree.insert([{ ...b }])
	tree.children(null)
	// Between two that share a key there's no key to give.
	tree.create({ id: 'new', title: 'New', kind: 'page' }, { after: 'b' })
	expect(tree.children(null).map((n) => n.id)).toEqual(['a', 'b', 'new', 'c'])
	expect(new Set(tree.children(null).map((n) => n.order)).size).toBe(4)
})

describe('sync', () => {
	const n = (id: string, parent: string | null = null, more: object = {}) => ({ id, parent, order: '', kind: 'page', title: id, ...more }) as TreeNode
	const names = (tree: Tree, parent: string | null = null) => tree.children(parent, { trashed: true }).map((x) => x.id).join('')
	const listen = (tree: Tree) => {
		const told: string[] = []
		tree.subscribe((e) => told.push(`${e.type} ${e.ids.join()}`))
		return () => told.splice(0)
	}

	it('tells only of what differs, and of nothing when nothing does', () => {
		const list = () => [n('a'), n('b'), n('c'), n('d', 'b', { icon: { type: 'emoji', emoji: '🌊' } })]
		const tree = new Tree(list())
		const told = listen(tree)
		const held = tree.all()
		tree.sync(list())
		expect(told()).toEqual([])
		expect(tree.all().every((x, i) => x === held[i])).toBe(true)
		tree.sync([n('a'), n('b', null, { title: 'B' }), n('e'), n('d', 'b', { icon: { type: 'emoji', emoji: '🐚' } })])
		expect(told()).toEqual(['remove c', 'load b,e,d'])
		expect(names(tree)).toBe('abe')
		// The same in another order of keys, as a database may hand it back.
		tree.sync([{ title: 'a', kind: 'page', order: '', parent: null, id: 'a' }, ...tree.all().slice(1)])
		expect(told()).toEqual([])
		tree.sync([])
		expect(told()).toEqual(['remove a,b,d,e'])
	})

	it('keeps to one parent, and leaves what was inside a node taken out', () => {
		const tree = new Tree([n('a'), n('b'), n('x', 'a'), n('y', 'a', { trashed: 1 }), n('z', 'x'), n('w', 'b')])
		const told = listen(tree)
		tree.sync([n('y', 'a', { trashed: 1 }), n('v', 'a')], { parent: 'a' })
		expect(told()).toEqual(['remove x', 'load v'])
		expect(names(tree, 'a')).toBe('yv')
		expect(tree.get('z')?.parent).toBe('x')
		expect(names(tree) + names(tree, 'b')).toBe('abw')
		tree.sync([n('b'), n('a')], { parent: null })
		expect(names(tree)).toBe('ba')
		expect(told()).toHaveLength(1)
		// One that moved here from a folder not listed.
		tree.sync([n('w', 'a'), n('v', 'a')], { parent: 'a' })
		expect(names(tree, 'a') + names(tree, 'b')).toBe('wv')
	})

	it('refuses a parent that is undefined, which would empty the rest of the tree', () => {
		const tree = new Tree([n('a'), n('b', 'a')])
		const missing: { id: string } | undefined = undefined as { id: string } | undefined
		expect(() => tree.sync([], { parent: missing?.id })).toThrow('parent is undefined')
		expect(tree.all()).toHaveLength(2)
		tree.sync([])
		expect(tree.all()).toHaveLength(0)
	})

	it.each([1, 2, 3])('gives the tree a fresh load would, whatever it held (seed %i)', (seed) => {
		const { int, pick, chance } = random(seed)
		const ids = Array.from({ length: 24 }, (_, i) => `n${i}`)
		const keyed = seed === 3
		// Parents above their children, each level in a changing order.
		const listing = () => {
			const list = ids.filter(() => chance(0.8)).map((id) => ({ ...n(id, chance(0.3) ? null : `n${int(6)}`, { title: pick(TITLES), ...(chance(0.1) && { trashed: 1 + int(3) }) }), order: keyed ? `a${1 + int(9)}` : '' }))
			for (let i = 0; i < 6; i++) list.splice(int(list.length), 0, ...list.splice(int(list.length), 1))
			return list.map((x) => (x.parent === x.id ? { ...x, parent: null } : x))
		}
		const tree = new Tree(listing())
		const told = listen(tree)
		const shape = (t: Tree) => Object.fromEntries([null, ...ids].map((p) => [p, t.children(p, { trashed: true }).map(({ order: _, ...x }) => x)]))
		for (let step = 0; step < 60; step++) {
			for (const p of ids.slice(0, 6)) tree.children(p)
			if (chance(0.3)) tree.move(pick(ids), chance(0.5) ? null : pick(ids), { index: int(4) })
			const list = listing()
			const before = new Map(tree.all().map((x) => [x.id, x]))
			told()
			tree.sync(list.map((x) => ({ ...x })))
			expect(shape(tree)).toEqual(shape(new Tree(list)))
			// Each id told of once: gone, or another record now.
			const heard = told().flatMap((t) => t.split(' ')[1].split(','))
			const differ = [...new Set([...before.keys(), ...tree.all().map((x) => x.id)])].filter((id) => before.get(id) !== (tree.has(id) ? tree.get(id) : undefined))
			expect([...heard].sort()).toEqual(differ.sort())
			tree.sync(list.map((x) => ({ ...x })))
			expect(told()).toEqual([])
		}
	})
})
