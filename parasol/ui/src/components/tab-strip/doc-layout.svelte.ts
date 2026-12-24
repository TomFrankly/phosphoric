/**
 * DocLayout: the content area split into groups (VS Code's editor groups), each a tab row of its
 * own (a TabSet). A tree: a split lays its children side by side (`row`) or stacked (`column`),
 * at `sizes` (fractions of it, summing to 1), and its leaves are the groups. DocGroups draws it.
 *
 * - One group is active (it has focus, or had it last). `doc` is its open document: an inspector
 *   beside the layout shows that one, so it follows focus from group to group.
 * - A document may be open in several groups at once. The app keeps one copy of its state, so
 *   every group showing it updates together.
 * - A group whose last tab closes or moves away goes, and its space goes to its neighbour. The
 *   last group stays (empty) and the app decides what to show.
 * - A split with one child left is replaced by that child.
 */
import { TabSet, tabStamp, type OpenHow, type OpenTab, type SavedTabSet } from './tab-set.svelte'

export type DocGroup<Doc> = { kind: 'group'; id: string; tabs: TabSet<Doc> }
export type DocSplit<Doc> = { kind: 'split'; id: string; dir: 'row' | 'column'; sizes: number[]; children: DocNode<Doc>[] }
export type DocNode<Doc> = DocGroup<Doc> | DocSplit<Doc>

/** Which side of a group a new one goes. */
export type SplitSide = 'left' | 'right' | 'up' | 'down'

/** `open`'s places, plus `side`: the group to the right of the active one (made if there's none). */
export type LayoutOpenHow = OpenHow | 'side'

export type SavedDocNode<Doc> = { tabs: SavedTabSet<Doc> } | { dir: 'row' | 'column'; sizes: number[]; children: SavedDocNode<Doc>[] }
/** What a DocLayout saves: the tree, and the active group's place among the groups (in reading order). */
export type SavedDocLayout<Doc> = { root: SavedDocNode<Doc>; active?: number }

let seq = 0
const newId = (p: string) => `${p}${++seq}`

const axisOf = (side: SplitSide): 'row' | 'column' => (side === 'left' || side === 'right' ? 'row' : 'column')
const before = (side: SplitSide) => side === 'left' || side === 'up'

/** The groups under `node`, in reading order. */
export function leaves<Doc>(node: DocNode<Doc>): DocGroup<Doc>[] {
	return node.kind === 'group' ? [node] : node.children.flatMap((c) => leaves(c))
}

/**
 * The least `node` can take along `axis`, in px, when each group needs `min` (width for rows,
 * height for columns) and each divider `gap`.
 */
export function minSize<Doc>(node: DocNode<Doc>, axis: 'row' | 'column', min: { row: number; column: number }, gap = 0): number {
	if (node.kind === 'group') return min[axis]
	const own = node.children.map((c) => minSize(c, axis, min, gap))
	return node.dir === axis ? own.reduce((a, b) => a + b, 0) + gap * (own.length - 1) : Math.max(...own)
}

/**
 * Sizes after the divider between child `i` and `i + 1` moves `delta` (a fraction of the split),
 * each child kept at its least (`mins`, fractions). Only the two children beside it change.
 */
export function resizePair(sizes: readonly number[], i: number, delta: number, mins: readonly number[]): number[] {
	const next = sizes.slice()
	const pair = sizes[i] + sizes[i + 1]
	const a = Math.max(mins[i], Math.min(pair - mins[i + 1], sizes[i] + delta))
	next[i] = a
	next[i + 1] = pair - a
	return next
}

export class DocLayout<Doc> {
	root = $state<DocNode<Doc>>({ kind: 'group', id: newId('g'), tabs: new TabSet<Doc>() })
	/** The active group's id. */
	activeId = $state('')
	/**
	 * Told the documents of tabs someone closed (`close`: a tab's ×, its menu, Close tab), before
	 * they go: ContentTabs keeps them for Reopen closed tab. Not told for `forget` or a moved tab.
	 */
	onclosed?: (docs: Doc[]) => void
	/**
	 * The most groups there may be. At the limit a split doesn't make another: the tab (or document)
	 * goes into the group on that side, else the nearest other one, as a new tab there.
	 */
	maxGroups = Infinity

	constructor(saved?: SavedDocLayout<Doc> | SavedTabSet<Doc>) {
		this.activeId = this.root.id
		if (saved) this.restore('root' in saved ? saved : { root: { tabs: saved } })
	}

	/** Every group, in reading order. */
	get groups(): DocGroup<Doc>[] {
		return leaves(this.root)
	}

	/** The active group. */
	get group(): DocGroup<Doc> {
		return this.groups.find((g) => g.id === this.activeId) ?? this.groups[0]
	}

	/** The active group's open document: what an inspector beside the layout shows. */
	get doc(): Doc | undefined {
		return this.group.tabs.doc
	}

	find(id: string): DocNode<Doc> | undefined {
		const walk = (n: DocNode<Doc>): DocNode<Doc> | undefined => (n.id === id ? n : n.kind === 'split' ? n.children.map(walk).find(Boolean) : undefined)
		return walk(this.root)
	}

	parentOf(id: string): DocSplit<Doc> | undefined {
		const walk = (n: DocNode<Doc>): DocSplit<Doc> | undefined => {
			if (n.kind !== 'split') return undefined
			if (n.children.some((c) => c.id === id)) return n
			return n.children.map(walk).find(Boolean)
		}
		return walk(this.root)
	}

	groupOf(id: string): DocGroup<Doc> | undefined {
		const n = this.find(id)
		return n?.kind === 'group' ? n : undefined
	}

	/** Makes a group the active one (focus moved into it). */
	focus = (id: string) => {
		const g = this.groupOf(id)
		if (!g) return
		this.activeId = id
		const tab = g.tabs.tab
		if (tab) tab.seen = tabStamp()
	}

	/** Shows `doc` in the active group (see OpenHow), or in the group to its right (`side`). Returns the group's id. */
	open(doc: Doc, how: LayoutOpenHow = 'here'): string {
		if (how !== 'side') {
			this.group.tabs.open(doc, how)
			return this.group.id
		}
		const next = this.neighbour(this.group.id, 'right')
		if (next) {
			next.tabs.open(doc, 'new')
			this.focus(next.id)
			return next.id
		}
		return this.split(this.group.id, 'right', { doc })
	}

	/** The tabs showing `doc` in every group, used last first. */
	tabsOf(doc: Doc): { group: DocGroup<Doc>; tab: OpenTab<Doc> }[] {
		return this.groups.flatMap((group) => group.tabs.tabsOf(doc).map((tab) => ({ group, tab }))).sort((a, b) => b.tab.seen - a.tab.seen)
	}

	/** Goes to the tab showing `doc` that was used last ("Jump to tab"). False when none does. */
	jump(doc: Doc): boolean {
		const hit = this.tabsOf(doc)[0]
		if (!hit) return false
		hit.group.tabs.select(hit.tab.id)
		this.focus(hit.group.id)
		return true
	}

	/**
	 * A new group on `side` of group `id`, made active, and its id. It shows `doc`, or moves tab
	 * `tab` there (from whichever group holds it), else shows the group's open document again.
	 * Moving a group's only tab beside itself changes nothing.
	 */
	split(id: string, side: SplitSide, what: { doc?: Doc; tab?: string } = {}): string {
		const target = this.groupOf(id)
		if (!target) return id
		if (this.groups.length >= this.maxGroups) {
			const next = this.neighbour(id, side) ?? this.groups.find((g) => g.id !== id)
			if (!next) return id
			if (what.tab !== undefined) this.moveTab(what.tab, next.id)
			else {
				const doc = what.doc ?? target.tabs.doc
				if (doc === undefined) return id
				next.tabs.open(doc, 'new')
				this.focus(next.id)
			}
			return next.id
		}
		let doc = what.doc ?? target.tabs.doc
		if (what.tab !== undefined) {
			const from = this.groups.find((g) => g.tabs.tabs.some((t) => t.id === what.tab))
			if (!from) return id
			if (from === target && from.tabs.tabs.length === 1) return id
			doc = from.tabs.tabs.find((t) => t.id === what.tab)!.doc
			this.take(from, what.tab)
		}
		if (doc === undefined) return id
		const group: DocGroup<Doc> = { kind: 'group', id: newId('g'), tabs: new TabSet<Doc>() }
		group.tabs.insert(doc)
		const axis = axisOf(side)
		const parent = this.parentOf(id)
		if (parent && parent.dir === axis) {
			const at = parent.children.findIndex((c) => c.id === id)
			const half = parent.sizes[at] / 2
			parent.sizes[at] = half
			const place = before(side) ? at : at + 1
			parent.children.splice(place, 0, group)
			parent.sizes.splice(place, 0, half)
		} else {
			const node = this.find(id)!
			const split: DocSplit<Doc> = { kind: 'split', id: newId('s'), dir: axis, sizes: [0.5, 0.5], children: before(side) ? [group, node] : [node, group] }
			this.replace(id, split)
		}
		this.focus(group.id)
		return group.id
	}

	/** Moves tab `tab` into group `to` at `index` (default: after its open tab), and opens it there. */
	moveTab(tab: string, to: string, index?: number) {
		const from = this.groups.find((g) => g.tabs.tabs.some((t) => t.id === tab))
		const target = this.groupOf(to)
		if (!from || !target) return
		if (from === target) {
			if (index !== undefined) from.tabs.move(tab, index > from.tabs.tabs.findIndex((t) => t.id === tab) ? index - 1 : index)
			from.tabs.select(tab)
			this.focus(to)
			return
		}
		const t = from.tabs.tabs.find((x) => x.id === tab)!
		target.tabs.insert(t.doc, index, false, t.pinned)
		this.take(from, tab)
		this.focus(to)
	}

	/** Closes tabs in group `id`; the group goes when it's empty (not the last). */
	close = (id: string, tabs: string[]) => {
		const g = this.groupOf(id)
		if (!g) return
		const docs = g.tabs.tabs.filter((t) => tabs.includes(t.id)).map((t) => t.doc)
		if (docs.length) this.onclosed?.(docs)
		g.tabs.close(tabs)
		if (!g.tabs.tabs.length) this.removeGroup(id)
	}

	/** Closes a whole group, its tabs and all (not the last). */
	removeGroup(id: string) {
		const parent = this.parentOf(id)
		if (!parent) return
		const order = this.groups.map((g) => g.id)
		const at = parent.children.findIndex((c) => c.id === id)
		const freed = parent.sizes[at]
		parent.children.splice(at, 1)
		parent.sizes.splice(at, 1)
		parent.sizes[Math.max(0, at - 1)] += freed
		if (parent.children.length === 1) this.replace(parent.id, parent.children[0])
		if (this.activeId === id || !this.groupOf(this.activeId)) {
			const i = order.indexOf(id)
			const next = order.slice(i + 1).find((g) => g !== id && this.groupOf(g)) ?? order.slice(0, i).reverse().find((g) => this.groupOf(g))
			if (next) this.focus(next)
		}
	}

	/** Closes `doc`'s tabs everywhere (it was deleted). */
	forget(doc: Doc) {
		for (const g of this.groups) {
			g.tabs.forget(doc)
			if (!g.tabs.tabs.length) this.removeGroup(g.id)
		}
	}

	/** Sets a split's sizes (fractions summing to 1). */
	resize(id: string, sizes: number[]) {
		const s = this.find(id)
		if (s?.kind === 'split') s.sizes = sizes
	}

	/** Makes every child of every split the same size. */
	even(id?: string) {
		const walk = (n: DocNode<Doc>) => {
			if (n.kind !== 'split') return
			n.sizes = n.children.map(() => 1 / n.children.length)
			n.children.forEach(walk)
		}
		walk(id ? (this.find(id) ?? this.root) : this.root)
	}

	/** The group next to `id` on `side`, if any: the nearest one inside the neighbouring part of the tree. */
	neighbour(id: string, side: SplitSide): DocGroup<Doc> | undefined {
		const axis = axisOf(side)
		let child = id
		let parent = this.parentOf(child)
		while (parent) {
			const at = parent.children.findIndex((c) => c.id === child)
			const to = at + (before(side) ? -1 : 1)
			if (parent.dir === axis && to >= 0 && to < parent.children.length) {
				const list = leaves(parent.children[to])
				return before(side) ? list[list.length - 1] : list[0]
			}
			child = parent.id
			parent = this.parentOf(child)
		}
		return undefined
	}

	save(): SavedDocLayout<Doc> {
		const walk = (n: DocNode<Doc>): SavedDocNode<Doc> => (n.kind === 'group' ? { tabs: n.tabs.save() } : { dir: n.dir, sizes: n.sizes.slice(), children: n.children.map(walk) })
		return { root: walk(this.root), active: Math.max(0, this.groups.findIndex((g) => g.id === this.activeId)) }
	}

	restore(saved: SavedDocLayout<Doc>) {
		const walk = (n: SavedDocNode<Doc>): DocNode<Doc> | undefined => {
			if ('tabs' in n) return n.tabs.open.length ? { kind: 'group', id: newId('g'), tabs: new TabSet<Doc>(n.tabs) } : undefined
			const kids = n.children.map(walk)
			const children = kids.filter((c): c is DocNode<Doc> => !!c)
			if (!children.length) return undefined
			if (children.length === 1) return children[0]
			const kept = n.sizes.filter((_, i) => kids[i])
			const total = kept.reduce((a, b) => a + b, 0) || 1
			return { kind: 'split', id: newId('s'), dir: n.dir, sizes: kept.map((s) => s / total), children }
		}
		this.root = walk(saved.root) ?? { kind: 'group', id: newId('g'), tabs: new TabSet<Doc>() }
		const groups = this.groups
		this.focus((groups[saved.active ?? 0] ?? groups[0]).id)
	}

	/** Keeps only the tabs whose document still exists. */
	keep(exists: (doc: Doc) => boolean) {
		for (const g of this.groups) {
			g.tabs.keep(exists)
			if (!g.tabs.tabs.length) this.removeGroup(g.id)
		}
	}

	// ---- inside ----
	/** Takes a tab out of a group, which goes when it's left empty (not the last). */
	private take(from: DocGroup<Doc>, tab: string) {
		from.tabs.close([tab])
		if (!from.tabs.tabs.length) this.removeGroup(from.id)
	}

	private replace(id: string, node: DocNode<Doc>) {
		if (this.root.id === id) {
			this.root = node
			return
		}
		const parent = this.parentOf(id)!
		const at = parent.children.findIndex((c) => c.id === id)
		// A split inside a split of the same direction joins it.
		if (node.kind === 'split' && node.dir === parent.dir) {
			const share = parent.sizes[at]
			parent.children.splice(at, 1, ...node.children)
			parent.sizes.splice(at, 1, ...node.sizes.map((s) => s * share))
		} else parent.children[at] = node
	}
}
