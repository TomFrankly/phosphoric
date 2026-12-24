/**
 * An editable tree's structure, as pure data and pure changes: sections (a site's nav groups)
 * holding nodes (pages), each node with nodes under it. Every change is an op that `apply` turns
 * into a new tree, leaving the old one as it was, so an editor can show a change at once and put
 * the old tree back if the server refuses it. The kit Tree (`@parasolui/ui/tree`) draws it; a host that
 * saves elsewhere sends the same ops to its server.
 *
 * Unit tested in tree-ops.test.ts.
 *
 *   let tree = $state<TreeSection[]>([{ id: 'guides', label: 'Guides', nodes: [{ id: 'start', label: 'Start here' }] }])
 *   tree = applyTreeOp(tree, { op: 'move', id: 'start', section: 'guides', index: 0 })
 */

export type TreeNode = {
	id: string
	label: string
	/** An icon name before the label. */
	icon?: string
	children?: TreeNode[]
}

/** A group of nodes under a heading. A section with no `label` has no heading (a tree with one unnamed section is a plain tree). */
export type TreeSection = { id: string; label?: string; nodes: TreeNode[] }

export type TreeOp =
	| { op: 'addSection'; id: string; label: string; index?: number }
	| { op: 'renameSection'; section: string; label: string }
	| { op: 'moveSection'; section: string; to: number }
	/** Only an empty section can go. */
	| { op: 'deleteSection'; section: string }
	/** A new node at `index` (default: the end) of a section, or under `parent` there. */
	| { op: 'add'; node: TreeNode; section: string; parent?: string; index?: number }
	| { op: 'rename'; id: string; label: string }
	/** Puts a node (with what is under it) at `index` in a section, or under `parent` there. `index` counts the list as it is, the node still in it. */
	| { op: 'move'; id: string; section: string; parent?: string; index: number }
	/** Takes a node out; the nodes under it take its place. */
	| { op: 'remove'; id: string }

/** Where a node is: its section, the list it sits in, its place there and the node above it in the tree. */
export type TreeSpot = { section: TreeSection; list: TreeNode[]; index: number; parent?: TreeNode }

export function findNode(tree: TreeSection[], id: string): TreeSpot | undefined {
	for (const section of tree) {
		const walk = (list: TreeNode[], parent?: TreeNode): TreeSpot | undefined => {
			for (let index = 0; index < list.length; index++) {
				if (list[index].id === id) return { section, list, index, parent }
				const inner = walk(list[index].children ?? [], list[index])
				if (inner) return inner
			}
		}
		const spot = walk(section.nodes)
		if (spot) return spot
	}
}

/** Every id under a node (not its own). */
export const idsUnder = (node: TreeNode): string[] => (node.children ?? []).flatMap((c) => [c.id, ...idsUnder(c)])

/** Whether `id` is `node` or somewhere under it: a node can't be dropped there. */
export const holds = (node: TreeNode, id: string) => node.id === id || idsUnder(node).includes(id)

// A JSON round trip: plain data, and it unwraps Svelte's $state proxies, which structuredClone can't.
const clone = (tree: TreeSection[]): TreeSection[] => JSON.parse(JSON.stringify(tree))
const tidy = (nodes: TreeNode[]): TreeNode[] => nodes.map(({ children, ...n }) => (children?.length ? { ...n, children: tidy(children) } : n))
const tidyAll = (tree: TreeSection[]) => tree.map((s) => ({ ...s, nodes: tidy(s.nodes) }))

const sectionOf = (tree: TreeSection[], id: string) => {
	const s = tree.find((x) => x.id === id)
	if (!s) throw new Error('That section isn’t there')
	return s
}
const nodeAt = (tree: TreeSection[], id: string) => {
	const at = findNode(tree, id)
	if (!at) throw new Error('That item isn’t there')
	return at
}
const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max))

/** The tree after a change, as a new tree. Throws, with a message to show, when the change can't be made. */
export function applyTreeOp(input: TreeSection[], o: TreeOp): TreeSection[] {
	const tree = clone(input)
	switch (o.op) {
		case 'addSection': {
			const label = o.label.trim()
			if (!label) throw new Error('A section needs a name')
			if (tree.some((s) => s.id === o.id)) throw new Error('That section is there already')
			tree.splice(clamp(o.index ?? tree.length, tree.length), 0, { id: o.id, label, nodes: [] })
			break
		}
		case 'renameSection': {
			const label = o.label.trim()
			if (!label) throw new Error('A section needs a name')
			sectionOf(tree, o.section).label = label
			break
		}
		case 'moveSection': {
			const s = sectionOf(tree, o.section)
			tree.splice(tree.indexOf(s), 1)
			tree.splice(clamp(o.to, tree.length), 0, s)
			break
		}
		case 'deleteSection': {
			const s = sectionOf(tree, o.section)
			if (s.nodes.length) throw new Error('Move or delete what’s in it first')
			tree.splice(tree.indexOf(s), 1)
			break
		}
		case 'add': {
			const label = o.node.label.trim()
			if (!label) throw new Error('It needs a name')
			if (findNode(tree, o.node.id)) throw new Error('That item is there already')
			const p = o.parent ? nodeAt(tree, o.parent) : undefined
			const list = p ? (p.list[p.index].children ??= []) : sectionOf(tree, o.section).nodes
			list.splice(clamp(o.index ?? list.length, list.length), 0, { ...o.node, label })
			break
		}
		case 'rename': {
			const label = o.label.trim()
			if (!label) throw new Error('It needs a name')
			const at = nodeAt(tree, o.id)
			at.list[at.index].label = label
			break
		}
		case 'move': {
			const at = nodeAt(tree, o.id)
			const node = at.list[at.index]
			if (o.parent && holds(node, o.parent)) throw new Error('It can’t go under itself')
			const target = sectionOf(tree, o.section)
			const dest = () => {
				if (!o.parent) return target.nodes
				const p = nodeAt(tree, o.parent)
				if (p.section !== target) throw new Error('That item isn’t in that section')
				return (p.list[p.index].children ??= [])
			}
			// `index` counts the list with the node still in it: taking it out first shifts what follows.
			let index = o.index
			if (dest() === at.list && at.index < index) index--
			at.list.splice(at.index, 1)
			const list = dest()
			list.splice(clamp(index, list.length), 0, node)
			break
		}
		case 'remove': {
			const at = nodeAt(tree, o.id)
			at.list.splice(at.index, 1, ...(at.list[at.index].children ?? []))
			break
		}
	}
	return tidyAll(tree)
}

// The keyboard's (and the menu's) way to every drag: each returns the op, or null where it can't go.

/** One place up or down among its siblings (Move Up, Move Down). */
export function nudgeOp(tree: TreeSection[], id: string, by: -1 | 1): TreeOp | null {
	const at = findNode(tree, id)
	if (!at) return null
	const to = at.index + by
	if (to < 0 || to >= at.list.length) return null
	return { op: 'move', id, section: at.section.id, parent: at.parent?.id, index: by > 0 ? to + 1 : to }
}

/** Under the node above it, at the end (Move Under Item Above). */
export function indentOp(tree: TreeSection[], id: string): TreeOp | null {
	const at = findNode(tree, id)
	if (!at || at.index === 0) return null
	const above = at.list[at.index - 1]
	return { op: 'move', id, section: at.section.id, parent: above.id, index: above.children?.length ?? 0 }
}

/** Out from under its parent, just after it (Move Out). */
export function outdentOp(tree: TreeSection[], id: string): TreeOp | null {
	const at = findNode(tree, id)
	if (!at?.parent) return null
	const p = findNode(tree, at.parent.id)!
	return { op: 'move', id, section: at.section.id, parent: p.parent?.id, index: p.index + 1 }
}

/** To the end of another section (Move To ▸ section). */
export function moveToSectionOp(tree: TreeSection[], id: string, section: string): TreeOp | null {
	const at = findNode(tree, id)
	const s = tree.find((x) => x.id === section)
	if (!at || !s || (s === at.section && !at.parent && at.index === at.list.length - 1)) return null
	return { op: 'move', id, section, index: s.nodes.length }
}

/** A section one place up or down. */
export function nudgeSectionOp(tree: TreeSection[], section: string, by: -1 | 1): TreeOp | null {
	const i = tree.findIndex((s) => s.id === section)
	const to = i + by
	if (i < 0 || to < 0 || to >= tree.length) return null
	return { op: 'moveSection', section, to }
}

/** An id for a new node or section, from its label, that the tree doesn't use yet. */
export function newTreeId(tree: TreeSection[], label: string): string {
	const root =
		label
			.toLowerCase()
			.replace(/['’]/g, '')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 48) || 'item'
	const taken = (id: string) => tree.some((s) => s.id === id) || !!findNode(tree, id)
	let id = root
	for (let i = 2; taken(id); i++) id = `${root}-${i}`
	return id
}

/** One row of the tree as drawn: a section's heading or a node, at its depth, in reading order. */
export type TreeRow =
	| { kind: 'section'; key: string; section: TreeSection; index: number; level: 1; setsize: number; posinset: number }
	| { kind: 'node'; key: string; node: TreeNode; section: TreeSection; parent?: TreeNode; index: number; siblings: number; level: number; setsize: number; posinset: number }

/**
 * The rows a reader sees, in order: each section's heading (a section with a label), then its
 * nodes while it's open, and under each node its own while that one is open. `isOpen` is asked
 * with a node's id or a section's key (`section:<id>`).
 */
export function treeRows(tree: TreeSection[], isOpen: (key: string) => boolean): TreeRow[] {
	const rows: TreeRow[] = []
	const headed = tree.filter((s) => s.label !== undefined)
	tree.forEach((section) => {
		const head = section.label !== undefined
		const base = head ? 2 : 1
		if (head) {
			rows.push({ kind: 'section', key: `section:${section.id}`, section, index: tree.indexOf(section), level: 1, setsize: headed.length, posinset: headed.indexOf(section) + 1 })
			if (!isOpen(`section:${section.id}`)) return
		}
		const walk = (list: TreeNode[], level: number, parent?: TreeNode) =>
			list.forEach((node, index) => {
				rows.push({ kind: 'node', key: node.id, node, section, parent, index, siblings: list.length, level, setsize: list.length, posinset: index + 1 })
				if (node.children?.length && isOpen(node.id)) walk(node.children, level + 1, node)
			})
		walk(section.nodes, base)
	})
	return rows
}
