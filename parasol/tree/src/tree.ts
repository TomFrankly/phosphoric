/**
 * The node tree: one tree for an app's pages, folders, docs, databases and views. Plain data and
 * plain TypeScript (no Svelte, no editor): a sidebar, breadcrumbs, an editor's `pages` service and
 * a server can all read the same store.
 *
 *   const tree = new Tree(nodes)
 *   const page = tree.create({ kind: 'page', title: 'Notes' }, { parent: 'home' })
 *   tree.move(page.id, 'archive', { after: null })   // first inside Archive
 *   tree.trash(page.id); tree.restore(page.id)        // back where it was
 *
 * - One parent per node. Siblings sort by `order`, a fractional index (order.ts), so a move or a
 *   reorder writes one node.
 * - Trash is a flag (`trashed`, when). A trashed node's descendants are in the trash with it but
 *   keep their own fields, so restoring the one node brings the whole branch back.
 * - Node records are never changed in place: every change makes a new record, so UIs that compare
 *   by reference see it.
 * - Apps keep their own fields on nodes (`Tree<MyNode>`); the tree carries them untouched.
 * - Loading is the app's choice: every node up front, or only what's read (TreeOptions' `fetch`,
 *   `fetchNode`, `search`). Reads answer from what's loaded and ask the loader for the rest once;
 *   what it adds arrives as a `load` event, so reactive reads re-run.
 * - What changed elsewhere comes in as a listing: `sync(nodes)`, or `sync(nodes, { parent })` for one
 *   folder. It works out what differs, so rereading a folder for one file's sake redraws one row.
 *
 *   const tree = new Tree([], {
 *     fetch: (parent, { kinds }) => api.children(parent, kinds),   // a database's views, not its rows
 *     fetchNode: (id) => api.node(id),                              // a breadcrumb, a link
 *     search: (q, { limit }) => api.search(q, limit),               // pages that aren't loaded
 *   })
 */
import { Kinds } from './kinds'
import { isKey, keyBetween, keysBetween, longestRun } from './order'
import type { Loaded, Patch, Place, TreeEvent, TreeNode, TreeOptions } from './types'

export type { Loaded, NodeIcon, Patch, Place, TreeEvent, TreeNode, TreeOptions } from './types'

const TOP = ''
const keyOf = (parent: string | null) => parent ?? TOP
/** The fetched-set key for a parent's children of only some kinds. */
const kidsKey = (parent: string | null, kinds: string[]) => `${keyOf(parent)}\u0000${kinds.join(',')}`
/** How siblings sort: by key, then by id for two that share one, so no two are equal. */
const bySibling = (a: TreeNode, b: TreeNode) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const randomId = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/**
 * A parent's loaded children, kept in order as they change: a renamed page among thousands costs
 * finding its place, not sorting them all again. An app may change a record where it is, telling
 * nobody, so a list is only as good as its records say when it's read (`holds`).
 */
type Kids<N> = {
	/** In order, trashed ones too. */
	all: N[]
	/** The key each was put in order by. */
	keys: string[]
	/** No two share a key, and every key is one. A list where they do (a broken import) is sorted again after each change. */
	distinct: boolean
	/** Changes since it was last read. After many in a row it's sorted once, when it's read, instead. */
	changes: number
	/** `all` itself was handed out, so it's no longer ours to change or to trust. */
	lent: boolean
}

/** What every node with nothing inside has, never changed. */
const NONE: Kids<never> = { all: [], keys: [], distinct: true, changes: 0, lent: false }

/** Where a key is among keys in order, or where it would go. */
function placeOf(keys: readonly string[], key: string): number {
	let lo = 0
	let hi = keys.length
	while (lo < hi) {
		const mid = (lo + hi) >> 1
		if (keys[mid] < key) lo = mid + 1
		else hi = mid
	}
	return lo
}

/** The ones not in the trash, in a list of their own. A long list is copied whole: seldom is one of them in the trash. */
function untrashed<N extends TreeNode>(all: readonly N[]): N[] {
	let at = 0
	if (all.length > 32) while (at < all.length && !all[at].trashed) at++
	if (at === all.length) return all.slice()
	const out: N[] = []
	for (let i = 0; i < all.length; i++) if (!all[i].trashed) out.push(all[i])
	return out
}

/** Whether every record still has the key it was put in order by. */
function holds({ all, keys }: Kids<TreeNode>): boolean {
	for (let i = 0; i < keys.length; i++) if (all[i].order !== keys[i]) return false
	return true
}

/**
 * Whether two records say the same: the same fields with the same values, the order of the fields
 * aside, and plain records and lists inside them the same way. Anything else inside (a date, a
 * class's own object) can't be told, so it counts as different, and so does what's nested past any
 * real record's depth (two that hold each other).
 */
function same(a: unknown, b: unknown, depth = 0): boolean {
	if (Object.is(a, b)) return true
	if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || depth > 100) return false
	const kind = Object.getPrototypeOf(a)
	if (kind !== Object.getPrototypeOf(b)) return false
	if (Array.isArray(a)) {
		if (!Array.isArray(b) || a.length !== b.length) return false
		for (let i = 0; i < a.length; i++) if (!same(a[i], b[i], depth + 1)) return false
		return true
	}
	if (kind !== Object.prototype && kind !== null) return false
	const keys = Reflect.ownKeys(a)
	return keys.length === Reflect.ownKeys(b).length && keys.every((k) => Object.hasOwn(b, k) && same((a as Record<PropertyKey, unknown>)[k], (b as Record<PropertyKey, unknown>)[k], depth + 1))
}

/**
 * Everything inside a node, depth first, each node once: a sync can bring parents that go in a
 * circle, and a tree can be deeper than the call stack.
 */
function inside<N extends TreeNode>(id: string, kids: (parent: string) => readonly N[]): N[] {
	const out: N[] = []
	const seen = new Set([id])
	const stack = [...kids(id)].reverse()
	for (let n = stack.pop(); n; n = stack.pop()) {
		if (seen.has(n.id)) continue
		seen.add(n.id)
		out.push(n)
		const below = kids(n.id)
		for (let i = below.length - 1; i >= 0; i--) stack.push(below[i])
	}
	return out
}

/**
 * How well a title matches a search: 0 the whole title, 1 its start, 2 anywhere in it, -1 not at
 * all (an empty query matches everything at 1). Case doesn't count.
 */
export function titleMatch(title: string, query: string): number {
	const q = query.trim().toLowerCase()
	const t = title.toLowerCase()
	return !q ? 1 : t === q ? 0 : t.startsWith(q) ? 1 : t.includes(q) ? 2 : -1
}

/** `titleMatch` with the query already trimmed and in lower case. */
function matchOf(title: string, q: string): number {
	if (!q) return 1
	const t = title.toLowerCase()
	const at = t.indexOf(q)
	return at > 0 ? 2 : at < 0 ? -1 : t.length === q.length ? 0 : 1
}

export type SearchOptions<N extends TreeNode> = {
	/** The most it returns (default 20). */
	limit?: number
	/** Keeps only these (a page search leaves out folders). */
	filter?: (node: N) => boolean
	/** Order among equally good matches: lower first. */
	rank?: (node: N) => number
	/** Includes nodes in the trash. */
	trashed?: boolean
}

export class Tree<N extends TreeNode = TreeNode> {
	readonly kinds: Kinds
	#nodes = new Map<string, N>()
	/** Each parent's children in order, once they've been read. */
	#kids = new Map<string, Kids<N>>()
	/** Each parent's children's ids (the top level under TOP), kept as nodes come and go, so a parent's children are found without walking every node. */
	#under = new Map<string, Set<string>>()
	/**
	 * An app changed a record's parent where it is and gave it back, so `#under` has it in two places.
	 * From then on each parent's children are gathered and sorted again after a change.
	 */
	#astray = false
	/** For a subclass that wants it (null: nobody does): the parent each node that left one was in when an event last told of it, until the subclass has told of it leaving. */
	protected left: Map<string, string | null> | null = null
	#fetched = new Set<string>()
	#asked = new Set<string>()
	/** Above 0 while a loader is being asked: events wait for a microtask, so a read in a reactive UI never writes state. */
	#asking = 0
	/** Goes up on every `load`, so a loader's late answer for a tree since replaced is dropped. */
	#gen = 0
	/** Goes up on every change to what the tree holds: a filter or a rank a search asks may load or change nodes. */
	#edits = 0
	/** The nodes a loader brought that no event has told of yet. */
	#waiting = new Set<string>()
	#listeners = new Set<(e: TreeEvent) => void>()
	#opts: TreeOptions<N>

	constructor(nodes: N[] = [], opts: TreeOptions<N> = {}) {
		this.kinds = opts.kinds ?? new Kinds()
		this.#opts = opts
		this.load(nodes)
	}

	// Reading

	/** A node by id. One the tree doesn't hold is asked of `fetchNode` (once); a loader that answers now makes this return it. */
	get(id: string): N | undefined {
		const n = this.#nodes.get(id)
		if (n || !this.#opts.fetchNode || this.#asked.has(id)) return n
		this.#asked.add(id)
		this.#ask(() => this.#opts.fetchNode!(id), () => this.#asked.delete(id))
		return this.#nodes.get(id)
	}
	/** True when the node is loaded (never asks the loader). */
	has(id: string): boolean {
		return this.#nodes.has(id)
	}
	/** For a subclass: whether a node is loaded, and an event has said so. */
	protected isTold(id: string): boolean {
		return this.#nodes.has(id) && !this.#waiting.has(id)
	}
	/** For a subclass: the same for a parent, which one of its children tells of too. */
	protected isParentTold(parent: string | null): boolean {
		if (parent === null || this.isTold(parent)) return true
		for (const id of this.#under.get(parent) ?? []) if (!this.#waiting.has(id)) return true
		return false
	}
	/** Every loaded node, trashed ones too (for saving). */
	all(): N[] {
		return [...this.#nodes.values()]
	}
	get size() {
		return this.#nodes.size
	}

	/** A node's children in order (the top level for null), without trashed ones unless asked; `listed` keeps only what a sidebar shows. */
	children(parent: string | null, opts: { trashed?: boolean; listed?: boolean } = {}): readonly N[] {
		const kind = this.#kindOf(parent)
		const kids = this.#read(parent, kind, opts)
		if (opts.trashed && !opts.listed) {
			kids.lent = true
			return kids.all
		}
		if (!opts.listed) return untrashed(kids.all)
		return kids.all.slice().filter(this.#shows(kind, opts))
	}
	#kindOf(parent: string | null): string | null {
		return parent === null ? null : (this.get(parent)?.kind ?? null)
	}
	/** A parent's children, asking the loader for what a read of them needs. */
	#read(parent: string | null, kind: string | null, opts: { trashed?: boolean; listed?: boolean }): Kids<N> {
		this.#fetchKids(parent, opts.listed && kind !== null ? this.kinds.get(kind)?.listed : undefined)
		return this.#loadedKids(parent, opts.trashed && !opts.listed)
	}
	/** Whether a read of a parent's children gives one, by the parent's kind. */
	#shows(kind: string | null, opts: { trashed?: boolean; listed?: boolean }): (n: N) => boolean {
		return (n) => (opts.trashed || !n.trashed) && (!opts.listed || this.kinds.listed(kind, n.kind))
	}
	/** The `children` whose answer `hasChildren` knows without asking for the list; an app's own is asked. */
	protected known: unknown = Tree.prototype.children
	/** True when the node has children (that a sidebar lists, with `listed`). Before they're loaded, TreeOptions' `hasChildren` may answer. */
	hasChildren(id: string, opts: { listed?: boolean } = {}): boolean {
		const n = this.#nodes.get(id)
		if (n && this.#opts.fetch && this.#opts.hasChildren && !this.#fetched.has(keyOf(id))) {
			const only = opts.listed ? this.kinds.get(n.kind)?.listed : undefined
			if (!only || !this.#fetched.has(kidsKey(id, only))) {
				const hint = this.#opts.hasChildren(n, opts)
				if (hint !== undefined) return hint
			}
		}
		if (this.children !== this.known || this.#astray) return this.children(id, opts).length > 0
		const kind = this.#kindOf(id)
		return this.#read(id, kind, opts).all.some(this.#shows(kind, opts))
	}
	/** Whether a parent's children have been asked of the loader (always true with no `fetch`). */
	isFetched(parent: string | null): boolean {
		return !this.#opts.fetch || this.#fetched.has(keyOf(parent))
	}

	/**
	 * Nodes whose title has the text, best first: the loaded ones, with what TreeOptions' `search`
	 * finds beyond them (added to the tree, so `get` and `path` know them). A loader that answers
	 * later adds its nodes then, as a `load` event: searching again finds them.
	 */
	search(query: string, opts: SearchOptions<N> = {}): N[] {
		const limit = opts.limit ?? 20
		const q = query.trim().toLowerCase()
		const { fetch, fetchNode } = this.#opts
		const asks = !!(opts.filter || opts.rank)
		/** A filter, a rank or a look at what's above a node may load more, so they're asked about every match, in the order they're found. */
		const loads = (!!fetchNode && !opts.trashed) || (asks && !!(fetch || fetchNode || this.#opts.search))
		/** The matches by how good they are, each in the order they're found. */
		const matches: Iterable<N>[] = [[], [], [], []]
		const add = (n: N, how: number) => (matches[how] as N[]).push(n)

		const found = new Map<string, number>()
		if (this.#opts.search) {
			// What the loader matched on other things than the title (a body's text) comes after the title matches.
			for (const n of this.#ask(() => this.#opts.search!(query, { limit }))) {
				const how = matchOf(n.title, q)
				found.set(n.id, how >= 0 ? how : 3)
			}
			for (const [id, how] of found) add(this.#nodes.get(id)!, how)
		}
		// Only now: what the loader found may be in the trash.
		const isTrashed = opts.trashed ? (): boolean => false : this.#trashCheck()
		let keep = (n: N) => (!opts.filter || opts.filter(n)) && !isTrashed(n)
		let rank = opts.rank && ((n: N) => opts.rank!(n) ?? 0)
		// A copy when the app is asked about them: it may change the tree as they're gone through.
		if (!q && !loads && !found.size) matches[1] = asks ? [...this.#nodes.values()] : this.#nodes.values()
		else {
			const hits: N[] = []
			for (const n of this.#nodes.values()) {
				const how = matchOf(n.title, q)
				if (how < 0) continue
				if (loads) hits.push(n)
				if (!found.has(n.id)) add(n, how)
			}
			if (loads) {
				const kept = new Set([...[...found.keys()].map((id) => this.#nodes.get(id)!), ...hits.filter((n) => !found.has(n.id))].filter(keep))
				keep = (n) => kept.has(n)
				if (rank) {
					const ranks = new Map([...kept].map((n) => [n, rank!(n)]))
					rank = (n) => ranks.get(n)!
				}
			}
		}

		// Best first, and no further than it takes.
		const out: N[] = []
		const enough = limit >= 0 ? limit : Infinity
		for (const list of matches) {
			const from = out.length
			for (const n of list) {
				if (!rank && out.length >= enough) break
				if (keep(n)) out.push(n)
			}
			if (rank && out.length > from) {
				const ranked = out.splice(from).map((n) => ({ n, r: rank!(n) }))
				for (const { n } of ranked.sort((a, b) => a.r - b.r)) out.push(n)
			}
			if (out.length >= enough) break
		}
		return out.slice(0, limit)
	}
	/** `isTrashed` for many nodes: while nothing changes, what's known of a parent answers for everything in it. */
	#trashCheck(): (n: N) => boolean {
		if (this.#opts.fetchNode) return (n) => this.isTrashed(n.id)
		const edits = this.#edits
		const known = new Map<string, boolean>()
		const inTrash = (id: string): boolean => {
			const below: string[] = []
			let trashed = false
			for (let at: string | null = id; at !== null; ) {
				const n = this.#nodes.get(at)
				const was = n && known.get(at)
				if (!n || was === false) break
				below.push(at)
				if (was || n.trashed !== undefined) {
					trashed = true
					break
				}
				// Parents in a circle come back to this, and stop.
				known.set(at, false)
				at = n.parent
			}
			if (trashed) for (const b of below) known.set(b, true)
			return trashed
		}
		return (n) => (edits !== this.#edits ? this.isTrashed(n.id) : n.trashed !== undefined || (n.parent !== null && inTrash(n.parent)))
	}

	/** From the top down to this node, itself last (breadcrumbs). Empty when it isn't in the tree. */
	path(id: string): N[] {
		const out: N[] = []
		const seen = new Set<string>()
		for (let n = this.get(id); n && !seen.has(n.id); n = n.parent === null ? undefined : this.get(n.parent)) {
			seen.add(n.id)
			out.push(n)
		}
		return out.reverse()
	}
	/** Everything inside a node, depth first, trashed ones too (asking the loader for each level). */
	descendants(id: string): N[] {
		return inside(id, (p) => this.#every(p))
	}
	/** True when the node or anything above it is in the trash. */
	isTrashed(id: string): boolean {
		return this.path(id).some((n) => n.trashed !== undefined)
	}
	/** The trash: each node put there (not what went in with it), latest first. */
	trashed(): N[] {
		const list: N[] = []
		for (const n of this.#nodes.values()) if (n.trashed !== undefined) list.push(n)
		return list.sort((a, b) => b.trashed! - a.trashed!)
	}

	// Changing

	/** Why `id` can't go into `parent`, or null when it can. */
	canMove(id: string, parent: string | null): string | null {
		const n = this.get(id)
		if (!n) return `No node ${id}`
		if (parent !== null) {
			if (!this.get(parent)) return `No node ${parent}`
			const up = this.path(parent)
			if (up.some((p) => p.id === id)) return "A node can't go inside itself"
			if (up.some((p) => p.trashed !== undefined)) return "Can't move into the trash"
		}
		return this.kinds.refuse(parent === null ? null : this.get(parent)!.kind, n.kind)
	}

	/** Makes a node (its id made up when not given), last among its siblings unless placed. Throws when it can't go there. */
	create(init: Partial<N> & { kind: string }, place: Place & { parent?: string | null } = {}): N {
		const parent = place.parent ?? init.parent ?? null
		const id = init.id ?? (this.#opts.newId ?? randomId)()
		if (this.#nodes.has(id)) throw new Error(`There's already a node ${id}`)
		if (parent !== null && (!this.get(parent) || this.isTrashed(parent))) throw new Error(`No node ${parent} to put it in`)
		const refused = this.kinds.refuse(parent === null ? null : this.get(parent)!.kind, init.kind)
		if (refused) throw new Error(refused)
		const { trashed: _, ...rest } = init
		const node = { title: '', ...rest, id, parent, order: this.#keyFor(parent, place, id) } as N
		this.#set(node)
		this.#emit('create', [id])
		return node
	}

	/** Moves a node into `parent` (null: the top level) at `place`. False, changing nothing, when it can't go there. */
	move(id: string, parent: string | null, place: Place = {}): boolean {
		if (this.canMove(id, parent)) return false
		const n = this.get(id)!
		this.#set({ ...n, parent, order: this.#keyFor(parent, place, id) })
		this.#emit('move', [id])
		return true
	}
	/** Moves a node among its siblings. */
	reorder(id: string, place: Place): boolean {
		return this.has(id) && this.move(id, this.get(id)!.parent, place)
	}

	/**
	 * Puts `ids` inside `parent` in this order (a page's page blocks, as the editor reports them),
	 * changing as few keys as it can. Others already inside keep their keys.
	 */
	arrange(parent: string | null, ids: string[]): string[] {
		const met = new Set<string>()
		const list = ids.filter((id) => !met.has(id) && (met.add(id), this.has(id)) && !this.canMove(id, parent))
		const keep = new Set(longestRun(list.map((id) => (this.get(id)!.parent === parent ? this.get(id)!.order : null))).map((i) => list[i]))
		const changed: string[] = []
		for (let i = 0; i < list.length; i++) {
			if (keep.has(list[i])) continue
			const next = i === 0 ? list.find((id) => keep.has(id)) : undefined
			this.#set({ ...this.get(list[i])!, parent, order: this.#keyFor(parent, i === 0 ? (next ? { before: next } : {}) : { after: list[i - 1] }, list[i]) })
			changed.push(list[i])
		}
		if (changed.length) this.#emit('move', changed)
		return changed
	}

	rename(id: string, title: string): boolean {
		return this.update(id, { title } as Patch<N>)
	}
	/** Changes a node's own fields (title, icon, cover, body, an app's fields). */
	update(id: string, patch: Patch<N>): boolean {
		const n = this.get(id)
		if (!n) return false
		const { id: _i, parent: _p, order: _o, trashed: _t, ...fields } = patch as Partial<N>
		this.#set({ ...n, ...fields })
		this.#emit('update', [id])
		return true
	}

	/** Puts a node (and so everything inside it) in the trash. */
	trash(id: string): boolean {
		const n = this.get(id)
		if (!n || n.trashed !== undefined) return false
		this.#set({ ...n, trashed: (this.#opts.now ?? Date.now)() })
		this.#emit('trash', [id, ...this.#loadedBelow(id)])
		return true
	}
	/** Takes a node out of the trash, back where it was; to the top level when its parent is gone or trashed. */
	restore(id: string): boolean {
		const n = this.get(id)
		if (!n || n.trashed === undefined) return false
		const { trashed: _, ...back } = n
		const lost = back.parent !== null && (!this.get(back.parent) || this.isTrashed(back.parent))
		const home = lost && !this.kinds.refuse(null, n.kind)
		this.#set((home ? { ...back, parent: null, order: this.#keyFor(null, {}, id) } : back) as N)
		this.#emit('restore', [id, ...this.#loadedBelow(id)])
		return true
	}
	/** Deletes a node and everything inside it for good (what's loaded: the event lists it, and the app deletes the rest where it keeps them). */
	purge(id: string): boolean {
		if (!this.has(id)) return false
		const gone = [id, ...this.#loadedBelow(id)]
		for (const g of gone) this.#drop(g)
		this.#emit('purge', gone)
		return true
	}

	/** Replaces every node (a saved tree, a fresh fetch). Missing or broken order keys are made, in the list's order. */
	load(nodes: N[]) {
		this.#edits++
		this.#nodes.clear()
		this.#kids.clear()
		this.#under.clear()
		this.#astray = false
		this.#fetched.clear()
		this.#asked.clear()
		this.#gen++
		this.#add(nodes)
		this.#emit('load', nodes.map((n) => n.id))
	}
	/** Adds or replaces nodes as they are, with no rules checked (lazy children, a sync). */
	insert(nodes: N[]) {
		this.#add(nodes)
		this.#emit('load', nodes.map((n) => n.id))
	}

	/**
	 * Makes the tree say what a listing says, telling only of what differs: adds what's new, replaces
	 * what changed, takes out what's gone. A listing that says what the tree does changes nothing and
	 * tells nobody. `nodes` is every node there is, or with `parent` every one right inside it (null:
	 * the top level), trashed ones too.
	 *
	 *   tree.sync(await api.pages())                      // the whole tree, fetched again
	 *   tree.sync(await readFolder(id), { parent: id })   // one folder that changed on disk
	 *
	 * - What was inside a node taken out stays, as `remove` leaves it.
	 * - Give new records, not ones changed in place: the very record held counts as unchanged. One that
	 *   says what the held one does is left out, so change the tree's records, not the listing's.
	 * - Nodes with no order key go in the listing's order, and keep the keys they have where those fit.
	 *   Where only some siblings have a key, one without stays where it is, and a new one goes last.
	 */
	sync(nodes: readonly N[], opts: { parent?: string | null } = {}): void {
		const { parent } = opts
		// `{ parent: folder?.id }` with no folder would take everything else out.
		if ('parent' in opts && parent === undefined) throw new Error('sync: parent is undefined. Leave it out for the whole tree, or pass null for the top level.')
		const listed = new Map(nodes.map((n) => [n.id, n]))
		const within: Iterable<string> = parent === undefined ? this.#nodes.keys() : (this.#under.get(keyOf(parent)) ?? [])
		const gone = [...within].filter((id) => !listed.has(id) && (parent === undefined || this.#nodes.get(id)!.parent === parent))
		for (const id of gone) this.#drop(id)
		const keys = this.#keysFor(listed.values(), parent)
		const changed = new Set<string>()
		const last: N[] = []
		for (const [id, n] of listed) {
			const old = this.#nodes.get(id)
			if (old === n) continue
			const order = isKey(n.order) ? n.order : keys.get(id)
			if (order === undefined) {
				last.push(n)
				continue
			}
			const node = order === n.order ? n : { ...n, order }
			if (old && same(node, old)) continue
			this.#set(node, old)
			changed.add(id)
		}
		this.#add(last, changed)
		if (gone.length) this.#emit('remove', gone)
		if (changed.size) this.#emit('load', [...changed])
	}

	/**
	 * Takes nodes out as a sync does (they're gone elsewhere), leaving what's inside them as it is:
	 * those keep their parent's id and show nowhere until they're moved or the parent comes back.
	 * Unlike `purge`, nothing below goes with them.
	 */
	remove(ids: string[]) {
		const gone = ids.filter((id) => this.#nodes.has(id))
		if (!gone.length) return
		for (const id of gone) this.#drop(id)
		this.#emit('remove', gone)
	}

	subscribe(fn: (e: TreeEvent) => void): () => void {
		this.#listeners.add(fn)
		return () => void this.#listeners.delete(fn)
	}

	// Inside

	/** Asks the parent's children of the loader, once (once per set of kinds, for a sidebar's read). */
	#fetchKids(parent: string | null, kinds?: string[]) {
		const fetch = this.#opts.fetch
		if (!fetch || this.#fetched.has(keyOf(parent))) return
		const key = kinds ? kidsKey(parent, kinds) : keyOf(parent)
		if (this.#fetched.has(key)) return
		this.#fetched.add(key)
		this.#ask(() => fetch(parent, kinds ? { kinds } : {}), () => this.#fetched.delete(key))
	}
	/** Asks a loader: adds what it answers now (returned) or later. A loader that fails is asked again next time (`retry`). */
	#ask(call: () => Loaded<N>, retry?: () => void): N[] {
		const gen = this.#gen
		this.#asking++
		try {
			const got = call()
			if (Array.isArray(got)) return this.#adopt(got)
			if (got && typeof (got as Promise<unknown>).then === 'function') {
				;(got as Promise<void | readonly N[]>).then(
					(later): void => {
						if (gen === this.#gen && Array.isArray(later)) this.#adopt(later)
					},
					(): void => {
						if (gen === this.#gen) retry?.()
					},
				)
			}
			return []
		} catch (err) {
			retry?.()
			throw err
		} finally {
			this.#asking--
		}
	}
	/** Adds what a loader found, keeping the tree's own copy of any it holds; returns the tree's records. */
	#adopt(nodes: readonly N[]): N[] {
		const fresh = nodes.filter((n) => !this.#nodes.has(n.id))
		if (fresh.length) {
			this.#add(fresh)
			this.#emit('load', fresh.map((n) => n.id))
		}
		return nodes.map((n) => this.#nodes.get(n.id)!)
	}
	/** A parent's loaded children in order, without asking the loader. `lend` when the list itself is to be handed out. */
	#loadedKids(parent: string | null, lend = false): Kids<N> {
		const key = keyOf(parent)
		let kids = this.#kids.get(key)
		if (!kids || (kids.changes && !holds(kids)) || (lend && kids === NONE)) {
			const all: N[] = []
			for (const id of this.#under.get(key) ?? []) all.push(this.#nodes.get(id)!)
			if (!lend && !all.length) return this.#kids.set(key, NONE), NONE
			all.sort(bySibling)
			// One removed after its parent was changed where it is leaves a hole here.
			const keys = all.map((n: N | undefined) => n?.order as string)
			const distinct = keys.every((k, i) => typeof k === 'string' && (i === 0 || keys[i - 1] < k))
			kids = { all, keys, distinct, changes: 0, lent: false }
			this.#kids.set(key, kids)
		}
		if (kids.changes) kids.changes = 0
		return kids
	}
	/** All of a parent's children, for the tree's own use: it doesn't hold on to the list, as whoever asks for it may. */
	#every(parent: string | null): readonly N[] {
		const lent = this.#kids.get(keyOf(parent))?.lent
		const list = this.children(parent, { trashed: true })
		const kids = this.#kids.get(keyOf(parent))
		if (kids && list === kids.all) kids.lent = !!lent
		return list
	}
	/** The ids of everything loaded inside a node. */
	#loadedBelow(id: string): string[] {
		return inside(id, (p) => this.#loadedKids(p).all).map((n) => n.id)
	}

	/**
	 * Puts nodes in as they are, and their ids into `changed`. One without a usable key goes after its
	 * siblings, in the list's order.
	 */
	#add(nodes: readonly N[], changed?: Set<string>): void {
		/** Each parent's last key so far, so a long list with no keys is gone through once. */
		const last = new Map<string, string | null>()
		for (const n of nodes) {
			const key = keyOf(n.parent)
			const old = this.#nodes.get(n.id)
			let node = n
			if (!isKey(n.order)) {
				if (old || !last.has(key)) last.set(key, this.#lastKey(n.parent, n.id))
				node = { ...n, order: keyBetween(last.get(key)!, null) }
			}
			this.#set(node, old)
			changed?.add(n.id)
			if (!last.size) continue
			// A node replaced may have been the last where it was: ask again.
			if (old) last.delete(keyOf(old.parent)), last.delete(key)
			else if (last.has(key) && (last.get(key) === null || node.order > last.get(key)!)) last.set(key, node.order)
		}
	}
	/**
	 * Keys for a listing's nodes that have none. Where it lists all of a parent's children, none with a
	 * key, they go in its order and as many as can keep the key they have. Elsewhere the listing's order
	 * says too little: those held keep theirs, and the rest (left out here) go last.
	 */
	#keysFor(nodes: Iterable<N>, parent: string | null | undefined): Map<string, string> {
		const keys = new Map<string, string>()
		const groups = new Map<string | null, { nodes: N[]; keyed: boolean }>()
		for (const n of nodes) {
			let group = groups.get(n.parent)
			if (!group) groups.set(n.parent, (group = { nodes: [], keyed: parent !== undefined && n.parent !== parent }))
			if (isKey(n.order)) group.keyed = true
			else group.nodes.push(n)
		}
		for (const [at, { nodes: list, keyed }] of groups) {
			const had = list.map((n) => {
				const old = this.#nodes.get(n.id)
				return old && old.parent === at ? old.order : null
			})
			const kept = keyed ? had.flatMap((key, i) => (key === null ? [] : [i])) : longestRun(had)
			for (const i of kept) keys.set(list[i].id, had[i]!)
			if (keyed) continue
			let from = 0
			for (const i of [...kept, list.length]) {
				const made = keysBetween(from ? keys.get(list[from - 1].id)! : null, had[i] ?? null, i - from)
				made.forEach((key, k) => keys.set(list[from + k].id, key))
				from = i + 1
			}
		}
		return keys
	}
	#lastKey(parent: string | null, id: string): string | null {
		let last: string | null = null
		for (const k of this.#under.get(keyOf(parent)) ?? []) {
			const m = this.#nodes.get(k)!
			if (m.id !== id && (last === null || m.order > last)) last = m.order
		}
		return last
	}
	#set(n: N, old = this.#nodes.get(n.id)) {
		this.#edits++
		const key = keyOf(n.parent)
		const from = old && keyOf(old.parent)
		if (from !== undefined) this.#leave(from, n.id, old!, from === key ? n : undefined)
		if (from !== key) this.#change(key, undefined, n)
		if (!old && this.#asking) this.#waiting.add(n.id)
		let set = this.#under.get(key)
		if (!set) this.#under.set(key, (set = new Set()))
		set.add(n.id)
		this.#nodes.set(n.id, n)
	}
	#drop(id: string) {
		const n = this.#nodes.get(id)
		if (!n) return
		this.#edits++
		this.#leave(keyOf(n.parent), id, n)
		this.#nodes.delete(id)
	}
	/** Takes a node from where its record says it is, or has `now` take its place there. */
	#leave(from: string, id: string, old: N, now?: N): void {
		if (!this.#under.get(from)?.delete(id) && !this.#astray) {
			this.#astray = true
			this.strayed()
			// What was read stays as it was read; the rest is to be sorted again, from `#under`.
			for (const [key, kids] of this.#kids) if (kids.changes) this.#kids.delete(key)
		}
		if (!now && this.left && !this.left.has(id) && !this.#waiting.has(id)) this.left.set(id, old.parent)
		this.#change(from, old, now)
	}
	/** For a subclass: called as a record is first found to be somewhere other than where it was put, before anything changes for it. */
	protected strayed(): void {}
	/** For a subclass: every node's id with where it was put (`''` for the top level). */
	protected *places(): Iterable<[id: string, parent: string]> {
		for (const [parent, ids] of this.#under) for (const id of ids) yield [id, parent]
	}
	/** Whether a node is where its record says it is. */
	protected isPlaced(n: N): boolean {
		return !!this.#under.get(keyOf(n.parent))?.has(n.id)
	}
	/** Keeps a parent's children in order as one comes (`now`), goes (`old`) or is replaced (both). Dropped, they're sorted when they're next read. */
	#change(key: string, old: N | undefined, now: N | undefined): void {
		const kids = this.#kids.get(key)
		if (!kids) return
		const { all, keys } = kids
		const drop = (): void => void this.#kids.delete(key)
		if (this.#astray || kids === NONE || kids.lent || !kids.distinct || ++kids.changes > 4 + (keys.length >> 6)) return drop()
		if (old) {
			const at = placeOf(keys, old.order)
			if (all[at] !== old) return drop()
			if (now && now.order === old.order) return void (all[at] = now)
			all.splice(at, 1)
			keys.splice(at, 1)
		}
		if (now) {
			const at = placeOf(keys, now.order)
			if (typeof now.order !== 'string' || keys[at] === now.order) return drop()
			all.splice(at, 0, now)
			keys.splice(at, 0, now.order)
		}
	}
	#emit(type: TreeEvent['type'], ids: string[]) {
		const send = () => {
			if (this.#waiting.size) for (const id of ids) this.#waiting.delete(id)
			for (const fn of [...this.#listeners]) fn({ type, ids })
		}
		if (this.#asking) queueMicrotask(send)
		else send()
	}

	/** A key for `id` at `place` among `parent`'s children. Trashed siblings count, so restoring one puts it back between the same neighbours. */
	#keyFor(parent: string | null, place: Place, id: string): string {
		const read = this.#every(parent)
		const kids = this.#kids.get(keyOf(parent))
		if (kids && read === kids.all && kids.distinct && !kids.lent && holds(kids)) {
			const key = this.#keyIn(kids, place, id)
			if (key !== undefined) return key
		}
		let all = read.filter((n) => n.id !== id)
		if (new Set(all.map((n) => n.order)).size < all.length) all = this.#rekey(all)
		const at = (sibling: string | null | undefined) => all.findIndex((n) => n.id === sibling)
		let hi: number
		if (place.after !== undefined) hi = place.after === null ? 0 : at(place.after) < 0 ? all.length : at(place.after) + 1
		else if (place.before !== undefined) hi = place.before === null || at(place.before) < 0 ? all.length : at(place.before)
		else if (place.index !== undefined) {
			const live = all.filter((n) => n.trashed === undefined)
			hi = place.index >= live.length ? all.length : at(live[Math.max(0, place.index)].id)
		} else hi = all.length
		return keyBetween(all[hi - 1]?.order ?? null, all[hi]?.order ?? null)
	}
	/** `#keyFor` where no two share a key, by looking the neighbors up; undefined when it takes all the siblings to tell. */
	#keyIn({ all, keys }: Kids<N>, place: Place, id: string): string | undefined {
		const find = (sibling: string | null | undefined) => {
			if (sibling == null) return -1
			const n = this.#nodes.get(sibling)
			const at = n && n.id === sibling ? placeOf(keys, n.order) : -1
			return at >= 0 && all[at] === n ? at : all.findIndex((n) => n.id === sibling)
		}
		/** The node itself is left out of the count: it's the one being placed. */
		const own = find(id)
		const count = own < 0 ? all.length : all.length - 1
		const orderAt = (i: number) => keys[own >= 0 && i >= own ? i + 1 : i] ?? null
		const at = (sibling: string | null | undefined) => {
			const i = sibling === id ? -1 : find(sibling)
			return own >= 0 && i > own ? i - 1 : i
		}
		let hi = count
		if (place.after !== undefined) {
			const after = at(place.after)
			hi = place.after === null ? 0 : after < 0 ? count : after + 1
		} else if (place.before !== undefined) {
			const before = at(place.before)
			hi = before < 0 ? count : before
		} else if (place.index !== undefined) {
			if (!count || !Number.isInteger(place.index) || all.some((n) => n.trashed !== undefined)) return undefined
			hi = Math.min(count, Math.max(0, place.index))
		}
		return keyBetween(hi > 0 ? orderAt(hi - 1) : null, hi < count ? orderAt(hi) : null)
	}
	/** Fresh keys for siblings that share one (a broken import): the only time a change touches more than one node. */
	#rekey(all: readonly N[]): N[] {
		const keys = keysBetween(null, null, all.length)
		const out = all.map((n, i) => ({ ...n, order: keys[i] }))
		for (const n of out) this.#set(n)
		this.#emit('move', out.map((n) => n.id))
		return out
	}
}
