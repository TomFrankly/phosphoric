/**
 * A tree as the rows that show: every node whose parents are all open, in the order a sidebar
 * draws them, each with its depth, its parent and its place among its siblings. A view that draws
 * only the rows near the screen (a windowed sidebar tree: @parasolui/ui's TreeList) works from this
 * list, not from nested elements, so the questions nesting used to answer in the page are answered
 * here: where a key moves focus (`flatKeyMove`), what sits under a row (`subtreeEnd`, `isUnder`),
 * what a typed letter finds (`flatTypeahead`), which rows to open to show one (`pathKeys`).
 *
 *   const rows = flattenTree(tree.children(null), {
 *     key: (n) => n.id,
 *     children: (n) => tree.children(n.id),
 *     hasChildren: (n) => tree.hasChildren(n.id),
 *     expanded: (n) => open.has(n.id),
 *   })
 *
 * `children` is read only for an open node, so lazy children load as rows are opened, and the cost
 * is the rows that show, never the whole tree. `treeRows(tree, expanded)` is the same for a Tree.
 * Plain functions over a plain array: build the list again when the tree or what's open changes
 * (a `$derived` in Svelte). A hundred thousand rows take a few milliseconds.
 */
import type { Tree } from './tree'
import type { TreeNode } from './types'

export type FlatRow<T> = {
	/** The node's key (its id), unique in the list. An `empty` row's is its parent's plus `EMPTY_ROW`. */
	key: string
	node: T
	/** 0 at the top level. */
	depth: number
	/** Its parent's key; null at the top level. */
	parent: string | null
	/** Its place among its siblings, from 1 (aria-posinset). */
	pos: number
	/** How many siblings there are, itself included (aria-setsize). */
	size: number
	/** It can be opened: it has rows inside, or may have (`expandable`). */
	expandable: boolean
	/** It's open: its rows (or its `empty` row) follow it. */
	expanded: boolean
	/** A stand-in under an open row with nothing inside ("No pages inside"). `node` is the open row's; it takes no focus and nothing drops on it. */
	empty?: true
}

export type FlatOptions<T> = {
	key: (node: T) => string
	/** A node's children, in order. Read only for an open node. Undefined (not loaded yet) counts as none. */
	children: (node: T) => readonly T[] | undefined
	/** Whether a node is open. */
	expanded: (node: T, key: string) => boolean
	/** Whether a node has children, without reading them (a closed row's chevron). Left out, its children are read. */
	hasChildren?: (node: T) => boolean
	/** A node that can be opened while it has nothing inside (a page): open, an `empty` row stands under it. */
	expandable?: (node: T) => boolean
}

/** What an `empty` row's key ends in, after its parent's key. */
export const EMPTY_ROW = '\u0000empty'

/** The rows that show, in order (see above). */
export function flattenTree<T>(roots: readonly T[], o: FlatOptions<T>): FlatRow<T>[] {
	const out: FlatRow<T>[] = []
	// A stack of sibling lists, not recursion: a tree can be deeper than the call stack.
	const stack: { list: readonly T[]; at: number; depth: number; parent: string | null }[] = [{ list: roots, at: 0, depth: 0, parent: null }]
	// Open rows drawn so far: a node inside itself (parents in a circle, from a sync) isn't drawn again.
	const opened = new Set<string>()
	while (stack.length) {
		const top = stack[stack.length - 1]
		if (top.at >= top.list.length) {
			stack.pop()
			continue
		}
		const node = top.list[top.at++]
		const key = o.key(node)
		if (opened.has(key)) continue
		const may = o.expandable?.(node) ?? false
		const open = o.expanded(node, key)
		// An open node's children are read (it draws them); a closed one's only when nothing else says.
		const kids = open ? (o.children(node) ?? []) : null
		const has = kids ? kids.length > 0 : o.hasChildren ? o.hasChildren(node) : (o.children(node)?.length ?? 0) > 0
		const expandable = has || may
		const expanded = open && expandable
		out.push({ key, node, depth: top.depth, parent: top.parent, pos: top.at, size: top.list.length, expandable, expanded })
		if (!expanded) continue
		opened.add(key)
		if (kids && kids.length) stack.push({ list: kids, at: 0, depth: top.depth + 1, parent: key })
		else out.push({ key: key + EMPTY_ROW, node, depth: top.depth + 1, parent: key, pos: 1, size: 1, expandable: false, expanded: false, empty: true })
	}
	return out
}

/** A Tree's rows that show: `flattenTree` over its children, reading only the open nodes'. */
export function treeRows<N extends TreeNode>(
	tree: Tree<N>,
	expanded: (id: string) => boolean,
	opts: {
		/** The node whose children are the top level; null (the default) for the tree's own. */
		parent?: string | null
		/** A sidebar's read: only the kinds each parent lists (Tree's `listed`). */
		listed?: boolean
		/** Nodes that can be opened with nothing inside (an `empty` row stands under them). */
		expandable?: (node: N) => boolean
	} = {},
): FlatRow<N>[] {
	const read = { listed: opts.listed }
	return flattenTree(tree.children(opts.parent ?? null, read), {
		key: (n) => n.id,
		children: (n) => tree.children(n.id, read),
		hasChildren: (n) => tree.hasChildren(n.id, read),
		expanded: (n) => expanded(n.id),
		expandable: opts.expandable,
	})
}

/** Where each row is, by key. */
export function flatIndex(rows: readonly { key: string }[]): Map<string, number> {
	const at = new Map<string, number>()
	for (let i = 0; i < rows.length; i++) at.set(rows[i].key, i)
	return at
}

/** The index just past row i's last descendant (i + 1 for a row with nothing showing under it). */
export function subtreeEnd(rows: readonly { depth: number }[], i: number): number {
	const depth = rows[i].depth
	let end = i + 1
	while (end < rows.length && rows[end].depth > depth) end++
	return end
}

/** Whether row `other` shows under row `i` (at any depth). */
export function isUnder(rows: readonly { depth: number }[], i: number, other: number): boolean {
	return other > i && other < subtreeEnd(rows, i)
}

/** Row i's first child that shows, if it's open with rows under it (an `empty` row doesn't count). */
export function firstChild<R extends { depth: number; empty?: true }>(rows: readonly R[], i: number): R | undefined {
	const next = rows[i + 1]
	return next && next.depth > rows[i].depth && !next.empty ? next : undefined
}

/** Row i's parent's index, -1 at the top level. */
export function parentIndex(rows: readonly { depth: number }[], i: number): number {
	const depth = rows[i].depth
	for (let p = i - 1; p >= 0; p--) if (rows[p].depth < depth) return p
	return -1
}

/**
 * The keys to open so a node shows, outermost first: its parents, from `parentOf` (the tree's own
 * record, since a row inside a closed one isn't in the flat list).
 */
export function pathKeys(key: string, parentOf: (key: string) => string | null | undefined): string[] {
	const out: string[] = []
	const seen = new Set<string>([key])
	for (let p = parentOf(key); p != null && !seen.has(p); p = parentOf(p)) {
		out.push(p)
		seen.add(p)
	}
	return out.reverse()
}

/** What a key does on a row: focus goes to another row, or the row opens or closes. */
export type FlatMove = { focus: number } | { expand: boolean }

/**
 * What a key does on row i, as a tree view's keys go (the WAI-ARIA tree pattern):
 * ↓ and ↑ the next and previous row, Home and End the first and last, Page Down and Page Up a
 * screen of rows (`page`), → opens a closed row or steps into an open one, ← closes an open row or
 * steps out to its parent (swapped when `rtl`). Null when the key isn't one of these or there's
 * nowhere to go (↑ on the first row), so the caller can leave the key to whatever is around the
 * tree. `empty` rows are stepped over.
 */
export function flatKeyMove(rows: readonly Pick<FlatRow<unknown>, 'depth' | 'expandable' | 'expanded' | 'empty'>[], i: number, key: string, opts: { page?: number; rtl?: boolean } = {}): FlatMove | null {
	const row = rows[i]
	if (!row) return null
	/** The nearest row that takes focus from `from`, stepping by `step`; -1 when there's none. */
	const seek = (from: number, step: 1 | -1) => {
		for (let k = from; k >= 0 && k < rows.length; k += step) if (!rows[k].empty) return k
		return -1
	}
	const to = (k: number): FlatMove | null => (k >= 0 && k !== i ? { focus: k } : null)
	const inward = opts.rtl ? 'ArrowLeft' : 'ArrowRight'
	const outward = opts.rtl ? 'ArrowRight' : 'ArrowLeft'
	switch (key) {
		case 'ArrowDown':
			return to(seek(i + 1, 1))
		case 'ArrowUp':
			return to(seek(i - 1, -1))
		case 'Home':
			return to(seek(0, 1))
		case 'End':
			return to(seek(rows.length - 1, -1))
		case 'PageDown': {
			const k = seek(Math.min(rows.length - 1, i + Math.max(1, opts.page ?? 10)), -1)
			return k > i ? { focus: k } : null
		}
		case 'PageUp': {
			const k = seek(Math.max(0, i - Math.max(1, opts.page ?? 10)), 1)
			return k >= 0 && k < i ? { focus: k } : null
		}
		case inward:
			if (!row.expandable) return null
			if (!row.expanded) return { expand: true }
			return firstChild(rows, i) ? { focus: i + 1 } : null
		case outward:
			if (row.expanded) return { expand: false }
			return to(parentIndex(rows, i))
		default:
			return null
	}
}

/**
 * The row typed letters go to: the next one after `from` (wrapping round) whose label starts with
 * `text`, whatever the case. One letter typed again and again walks the rows that start with it.
 * -1 when none does.
 */
export function flatTypeahead<R extends { empty?: true }>(rows: readonly R[], from: number, text: string, label: (row: R) => string): number {
	const typed = text.toLocaleLowerCase()
	if (!typed || !rows.length) return -1
	const same = [...typed].every((c) => c === typed[0])
	const want = same ? typed[0] : typed
	// The same letter again moves on from the row; a longer word can stay on the row it's reaching.
	const start = same ? from + 1 : Math.max(0, from)
	for (let n = 0; n < rows.length; n++) {
		const k = (((start + n) % rows.length) + rows.length) % rows.length
		const row = rows[k]
		if (!row.empty && label(row).toLocaleLowerCase().startsWith(want)) return k
	}
	return -1
}
