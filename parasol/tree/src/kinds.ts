/**
 * Node kinds: what each kind of node can do. The tree asks the registry before it places a node,
 * so an app's rules are flags here, not code in the tree. Kinds the registry doesn't know are
 * allowed everything (Parasol UI's models stay permissive; apps add constraints).
 *
 *   page       a body and pages inside it (Notion's page)
 *   folder     holds nodes, no body
 *   doc        a body, nothing inside
 *   database   its views and its rows' pages; rows themselves come from its data source
 *   view       a way of showing its database (table, board…), inside the database only
 *
 * Apps add their own: `kinds.add({ id: 'deck', body: true, children: ['slide'] })`.
 */
export type KindSpec = {
	id: string
	/** What menus call it ("Page", "Folder"). */
	label?: string
	/** Its default icon (a Lucide name). */
	icon?: string
	/** It has a body: an opaque document the editor (or the app) renders. */
	body?: boolean
	/** What it holds: true for anything, false for nothing, or the kinds it may hold. */
	children?: boolean | string[]
	/** The kinds it may sit inside (null for the top level). Left out: anywhere it's welcome. */
	parents?: (string | null)[]
	/**
	 * How its children are ordered: by `order` (a folder), or by where they're placed in its body
	 * (a page: its page blocks; the editor reports placements and the tree keeps `order` in step).
	 */
	childOrder?: 'order' | 'body'
	/** Children of these kinds are shown in sidebars; others are reached another way (a database's rows). */
	listed?: string[]
}

export const BUILT_IN: KindSpec[] = [
	{ id: 'page', label: 'Page', icon: 'lucide:file-text', body: true, children: true, childOrder: 'body' },
	{ id: 'folder', label: 'Folder', icon: 'lucide:folder', body: false, children: true },
	{ id: 'doc', label: 'Doc', icon: 'lucide:file', body: true, children: false },
	{ id: 'database', label: 'Database', icon: 'lucide:database', body: false, children: ['view', 'page'], listed: ['view'] },
	{ id: 'view', label: 'View', icon: 'lucide:table', body: false, children: false, parents: ['database'] },
]

export class Kinds {
	#specs = new Map<string, KindSpec>()

	constructor(specs: KindSpec[] = BUILT_IN) {
		for (const s of specs) this.add(s)
	}

	/** Adds a kind, or replaces one with the same id. */
	add(spec: KindSpec): this {
		this.#specs.set(spec.id, spec)
		return this
	}
	get(kind: string): KindSpec | undefined {
		return this.#specs.get(kind)
	}
	all(): KindSpec[] {
		return [...this.#specs.values()]
	}

	hasBody(kind: string): boolean {
		return this.get(kind)?.body ?? true
	}
	holdsChildren(kind: string): boolean {
		const c = this.get(kind)?.children ?? true
		return Array.isArray(c) ? c.length > 0 : c
	}

	/** Why a `child` node can't sit in a `parent` node (null for the top level), or null when it can. */
	refuse(parent: string | null, child: string): string | null {
		const spec = this.get(child)
		if (spec?.parents && !spec.parents.includes(parent)) return `A ${spec.label ?? child} can't go ${parent === null ? 'at the top level' : `in a ${this.label(parent)}`}`
		if (parent === null) return null
		const holds = this.get(parent)?.children ?? true
		if (holds === true) return null
		if (holds === false || !holds.includes(child)) return `A ${this.label(parent)} can't hold a ${this.label(child)}`
		return null
	}

	/** True when a `child` sits in its `parent`'s sidebar list (a database lists its views, not its rows). */
	listed(parent: string | null, child: string): boolean {
		if (parent === null) return true
		const only = this.get(parent)?.listed
		return !only || only.includes(child)
	}

	label = (kind: string) => this.get(kind)?.label ?? kind
}
