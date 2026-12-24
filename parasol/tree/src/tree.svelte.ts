/**
 * The tree for Svelte UIs: the same Tree, with reads that re-run when what they read changes.
 *
 *   const tree = new ReactiveTree(nodes)
 *   {#each tree.children(null) as page (page.id)} … {/each}
 *
 * Reads are fine-grained, so a big tree (a sidebar of thousands of pages) redraws only what a
 * change touches: `children(p)` and `hasChildren(p)` re-run when a node comes into or leaves `p`
 * or one of its children changes; `get(id)` and `has(id)` when that node changes; `path(id)` when
 * a node on the way up changes. `all`, `search`, `trashed` and `version` re-run on every change,
 * and `load` (every node replaced) re-runs everything. Node records are new objects after each
 * change, so a `$derived(tree.get(id))` sees renames.
 */
import { Tree, type SearchOptions, type TreeNode, type TreeOptions } from './tree'

const TOP = '\u0000top'
const keyOf = (parent: string | null) => parent ?? TOP

/**
 * A version for each key that's been read, and none for the rest: most of a big tree is on nobody's
 * screen. Svelte's proxy makes a signal the first time a property is read, one a derived can depend
 * on; a signal made here inside a derived wouldn't be. (A SvelteMap won't do: its missing keys share
 * one signal, so each new key would wake every reader.)
 */
class Versions {
	#at = versions()
	/** Each key known, and what the proxy has it under: every object has a `constructor` and the like, which it doesn't track. */
	#known = new Map<string, string>()
	#last = 0
	/** Depends on the key; false, doing nothing, for one not known yet. */
	read(key: string): boolean {
		const name = this.#known.get(key)
		if (name === undefined) return false
		void this.#at[name]
		return true
	}
	know(key: string) {
		if (!this.#known.has(key)) this.#known.set(key, key in Object.prototype ? `\u0000${key}` : key)
	}
	bump(key: string) {
		const name = this.#known.get(key)
		if (name !== undefined) this.#at[name] = ++this.#last
	}
}
function versions(): Record<string, number> {
	const at = $state({})
	return at
}

export class ReactiveTree<N extends TreeNode = TreeNode> extends Tree<N> {
	#version = $state(0)
	/** Bumped by `load`: every read depends on it. */
	#epoch = $state(0)
	/** A parent's children's version, by parent (TOP for the top level). */
	#kids = new Versions()
	/** A node's version, by id. */
	#node = new Versions()
	/** Where each node was at the last change: only once a record has been found somewhere other than where it was put. */
	#at: Map<string, string> | null = null
	#loading = false
	protected override known = ReactiveTree.prototype.children
	/** Set once the constructor is done (Tree's constructor calls `load` before this class's fields exist). */
	protected live = false

	constructor(nodes: N[] = [], opts: TreeOptions<N> = {}) {
		super(nodes, opts)
		this.live = true
		this.left = new Map()
		this.subscribe((e) => {
			this.#version++
			if (this.#loading) return this.#loaded()
			const told = new Set<string>()
			const bump = (parent: string | undefined): void => {
				if (parent === undefined || told.has(parent)) return
				told.add(parent)
				// One the tree doesn't hold is known by its children, and stays so when they've all left.
				if (!super.has(parent)) this.#kids.know(parent)
				this.#kids.bump(parent)
			}
			for (const id of e.ids) {
				const n = super.has(id) ? super.get(id) : undefined
				if (n && !this.isPlaced(n)) this.strayed()
				if (this.#at) bump(this.#at.get(id))
				else if (this.left!.has(id)) bump(keyOf(this.left!.get(id)!))
				this.left!.delete(id)
				if (n) {
					bump(keyOf(n.parent))
					this.#at?.set(id, keyOf(n.parent))
				} else {
					// One that's gone is still known: its coming back is what a reader waits for.
					this.#node.know(id)
					this.#kids.know(id)
					this.#at?.delete(id)
				}
				this.#node.bump(id)
			}
		})
	}

	/** An app changed a record's parent where it is: only where each was at the last change says whose children that changes. */
	protected override strayed() {
		if (!this.live || this.#at) return
		this.#at = new Map()
		for (const [id, parent] of this.places()) if (this.isTold(id)) this.#at.set(id, parent || TOP)
		for (const [id, parent] of this.left!) this.#at.set(id, keyOf(parent))
	}

	override load(nodes: N[]) {
		if (!this.live) return super.load(nodes)
		this.#at = null
		this.#loading = true
		try {
			super.load(nodes)
		} finally {
			// The event waits when a loader is the one replacing everything.
			if (this.#loading) this.#loaded()
		}
	}
	#loaded(): void {
		this.#loading = false
		this.left!.clear()
		this.#epoch++
	}
	/** For a node the tree has never told of there's no telling what brings it: that depends on every change. */
	#readKids(parent: string | null): void {
		if (!$effect.tracking()) return
		void this.#epoch
		const key = keyOf(parent)
		if (this.#kids.read(key)) return
		if (!this.isParentTold(parent)) return void this.#version
		this.#kids.know(key)
		this.#kids.read(key)
	}
	#readNode(id: string): void {
		if (!$effect.tracking()) return
		void this.#epoch
		if (this.#node.read(id)) return
		if (!this.isTold(id)) return void this.#version
		this.#node.know(id)
		this.#node.read(id)
	}

	/** Goes up by one on every change: read it to depend on the whole tree. */
	get version() {
		void this.#epoch
		return this.#version
	}

	override get(id: string): N | undefined {
		if (this.live) this.#readNode(id)
		return super.get(id)
	}
	override has(id: string): boolean {
		if (this.live) this.#readNode(id)
		return super.has(id)
	}
	override all(): N[] {
		if (this.live) void this.version
		return super.all()
	}
	override children(parent: string | null, opts?: { trashed?: boolean; listed?: boolean }): readonly N[] {
		if (this.live) this.#readKids(parent)
		return super.children(parent, opts)
	}
	override hasChildren(id: string, opts?: { listed?: boolean }): boolean {
		if (this.live) this.#readKids(id)
		return super.hasChildren(id, opts)
	}
	override isFetched(parent: string | null): boolean {
		if (this.live) this.#readKids(parent)
		return super.isFetched(parent)
	}
	override search(query: string, opts?: SearchOptions<N>): N[] {
		void this.version
		return super.search(query, opts)
	}
	override path(id: string): N[] {
		// Tree's path reads each node through `get`, so each one on the way up is depended on.
		return super.path(id)
	}
	override trashed(): N[] {
		void this.version
		return super.trashed()
	}
}
