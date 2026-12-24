/** The node tree's records and options (tree.ts). */
import type { Kinds } from './kinds'

export type TreeNode = {
	id: string
	/** The node it's inside; null at the top level. */
	parent: string | null
	/** Where it sorts among its siblings (a fractional index). */
	order: string
	/** What it is: a kind from the registry (kinds.ts). */
	kind: string
	title: string
	/** The node's own icon (a page's, shown in its header, its sidebar row, breadcrumbs and page blocks): see NodeIcon. */
	icon?: NodeIcon
	/** The cover picture's address. */
	cover?: string
	/** A reference to its body (an opaque document the app or editor stores and renders). */
	body?: string
	/** When it went in the trash (ms); left out when it isn't. */
	trashed?: number
	/** A database's data source (the app's id for it): its rows are queried there, not walked as children. */
	source?: string
}

/**
 * A node's icon, as the app keeps it: a string (an Iconify name "lucide:house", an emoji "🚀", a
 * picture's address) or an icon value (`{ type: 'icon', name: 'lucide:house', color: 'blue' }`,
 * `{ type: 'emoji', emoji }`, `{ type: 'picture', src }`: @parasolui/ui/icon-value's IconValue, drawn by
 * its Icon). The tree only stores it; an app that wants less narrows its picker, not this type.
 */
export type NodeIcon = string | { type: string; [key: string]: unknown }

/** Where a node goes among its new siblings. `after: null` is first; nothing given is last. */
export type Place = { after?: string | null; before?: string | null; index?: number }
export type TreeEvent = { type: 'load' | 'create' | 'move' | 'update' | 'trash' | 'restore' | 'purge' | 'remove'; ids: string[] }
/**
 * What a loader answers: the nodes it found (the tree adds them), or nothing (it calls `insert`
 * itself), now or later (a promise). Nodes the tree already holds are left as they are: its copy is
 * the newer one.
 */
export type Loaded<N extends TreeNode = TreeNode> = void | readonly N[] | Promise<void | readonly N[]>

/**
 * The tree's options. The loader options (`fetch`, `fetchNode`, `search`, `hasChildren`) are all
 * optional: an app that hands the tree every node up front (`new Tree(nodes)`) leaves them out; an
 * app with a server or a database's row pages loads only what's read.
 */
export type TreeOptions<N extends TreeNode = TreeNode> = {
	kinds?: Kinds
	newId?: () => string
	now?: () => number
	/**
	 * Lazy children: asked once per parent, the first time its children are read. A sidebar's read
	 * (`children(id, { listed: true })`) of a parent that lists only some kinds (a database lists its
	 * views, not its row pages) passes those `kinds`, so the loader can leave the rest out; a full
	 * read asks again without them.
	 */
	fetch?: (parent: string | null, opts: { kinds?: string[] }) => Loaded<N>
	/** One node by id, asked once the first time `get` or `path` reads one the tree doesn't hold (a link, a breadcrumb, an address). */
	fetchNode?: (id: string) => Loaded<N>
	/**
	 * Nodes matching a search, beyond what's loaded (a title index, a server). `search` merges them
	 * with the loaded nodes whose titles match, so the loader may also match on other things (a
	 * body's text). `limit` is how many the search will show.
	 */
	search?: (query: string, opts: { limit: number }) => Loaded<N>
	/**
	 * Whether a node has children, without loading them (a sidebar's chevron). Undefined: the tree
	 * loads its children to find out. Asked only until its children are loaded.
	 */
	hasChildren?: (node: N, opts: { listed?: boolean }) => boolean | undefined
}
/** What `update` may change: everything but where the node is (move) and whether it's trashed. */
export type Patch<N extends TreeNode> = Partial<Omit<N, 'id' | 'parent' | 'order' | 'trashed'>>
