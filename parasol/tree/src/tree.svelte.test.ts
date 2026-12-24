import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import { ReactiveTree } from './tree.svelte'
import type { TreeNode } from './types'

describe('the reactive tree in Svelte', () => {
	it('re-runs deriveds and effects that read it when it changes', () => {
		const t = new ReactiveTree([{ id: 'a', parent: null, order: 'V', kind: 'page', title: 'A' }])
		const seen: string[] = []
		const stop = $effect.root(() => {
			const kids = $derived(t.children(null).map((n) => n.title).join(','))
			const title = $derived(t.get('a')?.title)
			$effect(() => void seen.push(`${kids}|${title}`))
		})
		flushSync()
		t.rename('a', 'Apple')
		flushSync()
		t.create({ id: 'b', kind: 'page', title: 'B' })
		flushSync()
		t.trash('a')
		flushSync()
		expect(seen).toEqual(['A|A', 'Apple|Apple', 'Apple,B|Apple', 'B|Apple'])
		stop()
	})

	it('loads lazily inside a derived without writing state there, and re-runs when the load lands', async () => {
		const t = new ReactiveTree([], {
			fetch: (parent) => (parent === null ? [{ id: 'a', parent: null, order: 'a0', kind: 'page', title: 'A' }] : []),
			fetchNode: (id) => Promise.resolve(id === 'b' ? [{ id: 'b', parent: 'a', order: 'a0', kind: 'page', title: 'B' }] : []),
		})
		const seen: string[] = []
		const stop = $effect.root(() => {
			const kids = $derived(t.children(null).map((n) => n.title).join(','))
			const b = $derived(t.get('b')?.title ?? '-')
			$effect(() => void seen.push(`${kids}|${b}`))
		})
		flushSync()
		await new Promise((r) => setTimeout(r, 0))
		flushSync()
		expect(seen.at(0)).toBe('A|-')
		expect(seen.at(-1)).toBe('A|B')
		stop()
	})

	it('re-runs only the reads a change touches', () => {
		const n = (id: string, parent: string | null, title = id) => ({ id, parent, order: 'V', kind: 'page', title })
		const t = new ReactiveTree([n('a', null), n('b', null), n('a1', 'a'), n('b1', 'b')])
		const runs = { top: 0, a: 0, b: 0, path: 0 }
		const stop = $effect.root(() => {
			$effect(() => void (t.children(null), runs.top++))
			$effect(() => void (t.children('a'), runs.a++))
			$effect(() => void (t.children('b'), runs.b++))
			$effect(() => void (t.path('a1'), runs.path++))
		})
		flushSync()
		expect(runs).toEqual({ top: 1, a: 1, b: 1, path: 1 })
		// A rename inside B touches B's children only.
		t.rename('b1', 'B one')
		flushSync()
		expect(runs).toEqual({ top: 1, a: 1, b: 2, path: 1 })
		// A move from B to A touches both, not the top level.
		t.move('b1', 'a')
		flushSync()
		expect(runs).toEqual({ top: 1, a: 2, b: 3, path: 1 })
		// Renaming A changes the path to a1 (and A's own list, which reads A).
		t.rename('a', 'Apple')
		flushSync()
		expect(runs.path).toBe(2)
		expect(runs.top).toBe(2)
		// A sync's remove leaves what was inside where it was.
		t.remove(['a'])
		flushSync()
		expect(t.children(null).map((x) => x.id)).toEqual(['b'])
		expect(t.get('a1')?.parent).toBe('a')
		// load re-runs everything.
		t.load([n('c', null)])
		flushSync()
		expect(runs.b).toBe(4)
		expect(t.children(null).map((x) => x.id)).toEqual(['c'])
		stop()
	})

	it('re-runs a read of a node that was not there when it comes, whatever it is called', () => {
		const n = (id: string, parent: string | null) => ({ id, parent, order: 'V', kind: 'page', title: id })
		const t = new ReactiveTree([n('a', null)])
		const seen: string[] = []
		const stop = $effect.root(() => {
			for (const id of ['b', 'constructor']) {
				const title = $derived(t.get(id)?.title ?? '-')
				const kids = $derived(t.children(id).length)
				$effect(() => void seen.push(`${id} ${title} ${kids} ${t.isFetched(id)} ${t.hasChildren(id)}`))
			}
		})
		flushSync()
		t.insert([n('b', 'a'), n('constructor', 'a'), n('c', 'constructor')])
		flushSync()
		t.move('c', 'b')
		flushSync()
		seen.length = 0
		t.rename('constructor', 'x')
		flushSync()
		t.purge('c')
		flushSync()
		t.remove(['b'])
		flushSync()
		t.insert([n('b', null)])
		flushSync()
		expect(seen).toEqual(['constructor x 0 true false', 'b b 0 true false', 'b - 0 true false', 'b b 0 true false'])
		stop()
	})

	it('shows a record of the app its own changes, before and after it is inserted again', () => {
		const n = (id: string, title = id) => ({ id, parent: null, order: `V${id}`, kind: 'page', title }) as TreeNode
		const mine: TreeNode = $state(n('a'))
		const t = new ReactiveTree([n('b'), mine])
		let [saw, runs] = ['', 0]
		const stop = $effect.root(() => {
			$effect(() => {
				runs++
				saw = `${t.children(null).map((x) => x.title)} ${t.search('m').length} ${t.trashed().length}`
			})
		})
		const after = (change: () => void) => {
			change()
			flushSync()
			return saw
		}
		expect(after(() => {})).toBe('a,b 0 0')
		expect(after(() => (mine.title = 'M'))).toBe('M,b 1 0')
		for (let i = 0; i < 2; i++) after(() => t.insert([{ ...mine }]))
		const copy: TreeNode = $state(n('a', 'M'))
		after(() => t.insert([copy]))
		expect(after(() => (copy.title = 'Mine'))).toBe('Mine,b 1 0')
		expect(after(() => (copy.trashed = 1))).toBe('b 0 1')
		expect(runs).toBe(7)
		stop()
	})

	it('tells both parents of a record whose parent was changed where it is', () => {
		const n = (id: string, parent: string | null) => ({ id, parent, order: `V${id}`, kind: 'page', title: id }) as TreeNode
		const t = new ReactiveTree([n('a', null), n('b', null), n('x', 'a'), n('y', 'a'), n('z', 'b')])
		let runs: string[] = []
		const stop = $effect.root(() => {
			for (const id of ['a', 'b', 'y']) $effect(() => void (t.children(id), runs.push(id)))
		})
		flushSync()
		runs = []
		t.get('x')!.parent = 'b'
		t.rename('x', 'X')
		flushSync()
		expect(runs.sort()).toEqual(['a', 'b'])
		stop()
	})

	it('tells what waits on a parent the tree has never had that its loader found nothing', async () => {
		let answer = () => {}
		const t: ReactiveTree = new ReactiveTree([], { fetch: () => new Promise<void>((done) => (answer = () => (t.insert([]), done()))) })
		const seen: boolean[] = []
		const stop = $effect.root(() => {
			$effect(() => void seen.push(t.isFetched('gone')))
			$effect(() => void t.children('gone'))
		})
		flushSync()
		answer()
		flushSync()
		expect(seen).toEqual([false, true])
		stop()
	})

	it('wakes nobody for a place a page was fetched into and left at once', async () => {
		const tree = new ReactiveTree([{ id: 'a', parent: null, order: 'V', kind: 'page', title: 'A' }], { fetchNode: (id) => (id === 'x' ? [{ id, parent: null, order: 'W', kind: 'page', title: 'X' }] : []) })
		let runs = 0
		let inside = ''
		const stop = $effect.root(() => {
			$effect(() => void (tree.children(null), runs++))
			$effect(() => void (inside = tree.children('a').map((n) => n.id).join()))
		})
		flushSync()
		tree.move('x', 'a')
		await Promise.resolve()
		flushSync()
		expect([runs, inside]).toEqual([1, 'x'])
		tree.move('x', null)
		flushSync()
		expect([runs, inside]).toEqual([2, ''])
		stop()
	})

	it('tells what waits for a loader when the answer is what was here already', async () => {
		const n = (id: string, parent: string | null) => ({ id, parent, order: 'V', kind: 'page', title: id })
		const t: ReactiveTree = new ReactiveTree([n('a', null)], { fetch: async () => void t.insert([n('b', 'a')]) })
		t.insert([n('b', 'a')])
		const seen: boolean[] = []
		const stop = $effect.root(() => {
			$effect(() => void seen.push(t.isFetched('a')))
		})
		flushSync()
		void t.children('a')
		await Promise.resolve()
		flushSync()
		expect(seen).toEqual([false, true])
		stop()
	})

	it('sync redraws only what a listing changed', () => {
		const n = (id: string, parent: string | null, title = id) => ({ id, parent, order: '', kind: 'page', title })
		const t = new ReactiveTree([n('a', null), n('b', null), n('a1', 'a'), n('a2', 'a'), n('b1', 'b')])
		let runs: string[] = []
		const stop = $effect.root(() => {
			for (const id of ['a1', 'a2', 'b1']) $effect(() => void (t.get(id), runs.push(id)))
			for (const id of ['a', 'b']) $effect(() => void (t.children(id), runs.push(`in ${id}`)))
			$effect(() => void (t.version, runs.push('version')))
		})
		const after = (list: ReturnType<typeof n>[], parent: string) => {
			flushSync()
			runs = []
			t.sync(list, { parent })
			flushSync()
			return runs.sort()
		}
		expect(after([n('a1', 'a'), n('a2', 'a')], 'a')).toEqual([])
		expect(after([n('a1', 'a'), n('a2', 'a', 'Two')], 'a')).toEqual(['a2', 'in a', 'version'])
		expect(new Set(after([n('a2', 'a', 'Two'), n('new', 'a')], 'a'))).toEqual(new Set(['a1', 'in a', 'version']))
		stop()
	})
})
