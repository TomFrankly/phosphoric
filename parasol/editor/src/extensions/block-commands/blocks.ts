/**
 * Moving, duplicating, deleting and turning whole blocks: what the block grip, its menu and
 * Alt+Shift+Up / Down do. A block is a child of a container (the page, a quote; model/blocks.ts),
 * named by where it starts; a set of blocks is a list of starts in one container. A block takes
 * the blocks nested under it (the deeper ones after it) along. A set of blocks (a box
 * selection, boxSelect.ts) moves and deletes the same way, gathered together where it lands, and
 * never leaves its container: in a quote, the quote's lines move among themselves.
 */
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { NodeSelection, TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { blockIn, blockPos, blockSet, blockStarts, containerAt, deleteBlockRanges, isBlockNode, keptBlockAttrs, posOf, selectionBlock, type Container } from '../../model/blocks';
import { settleDepths } from '../../model/flat';
import { flatKind, groupEnd, isFlatListItem, outdentSurvivingListChildren, rowOf } from '../list';
import { depthOf, keepDepth, nests, withDepth } from '../../model/depth';

export { blockPos, groupEnd };

export type MoveDirection = 'up' | 'down';

/**
 * Meta on a move or a duplicate: the blocks it left, as child indices `{ from, to }` (to exclusive)
 * of the container whose content starts at `start` (in the changed document).
 */
export const MOVED_RANGE = 'blockMove.movedRange';
export type MovedRange = { from: number; to: number; start: number };

/** These blocks (indices of one container, `parent`) with the blocks nested under each: sorted, each once. */
export function withGroups(parent: PMNode, indices: Iterable<number>): number[] {
	const set = new Set<number>();
	for (const i of indices) {
		if (i < 0 || i >= parent.childCount) continue;
		for (let j = i; j < groupEnd(parent, i); j++) set.add(j);
	}
	return [...set].sort((a, b) => a - b);
}

/** The block starts with the blocks nested under each: sorted, in the first one's container. */
export function withGroupsAt(doc: PMNode, positions: Iterable<number>): number[] {
	const set = blockSet(doc, positions);
	if (!set) return [];
	const starts = blockStarts(set.container);
	return withGroups(set.container.node, set.indices).map((i) => starts[i]);
}

/** Where the block the selection starts in starts (in its innermost container); -1 in an empty page. */
export function blockPosAt(state: EditorState): number {
	return selectionBlock(state.selection.$from)?.pos ?? -1;
}

/** True when the blocks follow each other with none between. */
const contiguous = (set: number[]) => set.every((i, k) => k === 0 || i === set[k - 1] + 1);

/**
 * A run of blocks pulled up so each sits at most one level under the block above it, and the
 * blocks nested under one move by as much as it did. A block that can't nest above means depth 0.
 */
export function settleDroppedListDepths(nodes: PMNode[], previous: PMNode | null): PMNode[] {
	const depths = settleDepths(nodes.map(rowOf), previous ? rowOf(previous) : null);
	return nodes.map((node, k) => withDepth(node, depths[k]));
}

/** The container whose content starts at `start` in the transaction's document. */
const containerFrom = (tr: Transaction, start: number): Container => containerAt(tr.doc.resolve(start));

/** The blocks that nest from child `index` of the container at `start` on, settled under the block before them. */
export function settleFrom(tr: Transaction, start: number, index: number) {
	const c = containerFrom(tr, start);
	if (index < 0 || index >= c.node.childCount) return;
	const run: PMNode[] = [];
	for (let j = index; j < c.node.childCount && nests(c.node.child(j)); j++) run.push(c.node.child(j));
	const settled = settleDroppedListDepths(run, index > 0 ? c.node.child(index - 1) : null);
	let pos = posOf(c, index);
	run.forEach((node, k) => {
		if (settled[k] !== node) tr.setNodeMarkup(pos, undefined, settled[k].attrs);
		pos += node.nodeSize;
	});
}

/** The selection, if it was inside one of `nodes` (which started at `starts`): the same place where they landed, from `at`. */
export function keepSelectionIn(state: EditorState, tr: Transaction, starts: number[], nodes: PMNode[], at: number) {
	const sel = state.selection;
	let offset = 0;
	for (let k = 0; k < nodes.length; k++) {
		const start = starts[k];
		if (sel.from >= start && sel.to <= start + nodes[k].nodeSize) {
			const delta = at + offset - start;
			try {
				tr.setSelection(sel instanceof NodeSelection ? NodeSelection.create(tr.doc, sel.from + delta) : TextSelection.create(tr.doc, sel.anchor + delta, sel.head + delta));
			} catch {
				/* the mapped selection stays */
			}
			return;
		}
		offset += nodes[k].nodeSize;
	}
}

/**
 * Moves these blocks (starts, with the blocks nested under them) so they land together, in their
 * order, before child `to` of their container as it is now (its `childCount` for the end). Returns
 * null when that is where they already are. A selection inside one of them goes with it.
 */
export function moveBlocksTo(state: EditorState, positions: Iterable<number>, to: number): Transaction | null {
	const found = blockSet(state.doc, positions);
	if (!found) return null;
	const { container: c } = found;
	const set = withGroups(c.node, found.indices);
	if (contiguous(set) && to >= set[0] && to <= set[set.length - 1] + 1) return null;
	const all = blockStarts(c);
	const starts = set.map((i) => all[i]);
	const nodes = set.map((i) => c.node.child(i));
	const tr = state.tr;
	for (let k = set.length - 1; k >= 0; k--) tr.delete(starts[k], starts[k] + nodes[k].nodeSize);
	const landing = to - set.filter((i) => i < to).length;
	const now = containerFrom(tr, c.start);
	const at = posOf(now, landing);
	const placed = settleDroppedListDepths(nodes, landing > 0 ? now.node.child(landing - 1) : null);
	tr.insert(at, placed);
	settleFrom(tr, c.start, landing + placed.length);
	keepSelectionIn(state, tr, starts, nodes, at);
	return tr.setMeta(MOVED_RANGE, { from: landing, to: landing + placed.length, start: c.start } satisfies MovedRange).scrollIntoView();
}

/** Moves the block at `pos` (with its nested blocks) to before child `to` of its container. Null when it's already there. */
export const moveBlockTo = (state: EditorState, pos: number, to: number) => moveBlocksTo(state, [pos], to);

/**
 * Where one step up or down takes child `index` of `parent` (a container): past the block before
 * it (skipping the blocks nested under that block's parent), or past the next block and its nested blocks.
 */
export function stepTarget(parent: PMNode, index: number, dir: MoveDirection): number | null {
	if (dir === 'up') {
		// Never above a container's head (a toggle's summary).
		let first = 0;
		while (first < parent.childCount && !isBlockNode(parent.child(first))) first++;
		if (index <= first) return null;
		const depth = depthOf(parent.child(index));
		let j = index - 1;
		while (j > first && depthOf(parent.child(j)) > depth) j--;
		return j;
	}
	const end = groupEnd(parent, index);
	if (end >= parent.childCount) return null;
	return groupEnd(parent, end);
}

/** Where one step takes a set of children of `parent`: as stepTarget, from its first block up or past its last one down. */
export function stepTargetOf(parent: PMNode, indices: Iterable<number>, dir: MoveDirection): number | null {
	const set = withGroups(parent, indices);
	if (!set.length) return null;
	if (dir === 'up') return stepTarget(parent, set[0], 'up');
	const end = set[set.length - 1] + 1;
	if (end >= parent.childCount) return contiguous(set) ? null : end;
	return groupEnd(parent, end);
}

/** Where one step takes these blocks (starts) in their container; null at its top or bottom. */
export function stepTargetAt(doc: PMNode, positions: Iterable<number>, dir: MoveDirection): number | null {
	const found = blockSet(doc, positions);
	return found ? stepTargetOf(found.container.node, found.indices, dir) : null;
}

/** Alt+Shift+Up / Down and the block menu's Move Up / Move Down: the block holding the caret, or these (starts). */
export const moveBlocks =
	(dir: MoveDirection, positions?: number[]): Command =>
	(state, dispatch) => {
		const set = positions ?? [blockPosAt(state)];
		const to = stepTargetAt(state.doc, set, dir);
		// The key is the editor's either way, so it never extends the selection instead.
		if (to === null) return true;
		const tr = moveBlocksTo(state, set, to);
		if (tr && dispatch) dispatch(tr);
		return true;
	};

/** Copies of these blocks (starts, and their nested blocks), together after the last of them, with the caret in the first copy. */
export const duplicateBlocks =
	(positions: number[]): Command =>
	(state, dispatch) => {
		const found = blockSet(state.doc, positions);
		if (!found) return false;
		const { container: c } = found;
		const set = withGroups(c.node, found.indices);
		if (dispatch) {
			const nodes = set.map((i) => c.node.child(i));
			const after = set[set.length - 1] + 1;
			const at = posOf(c, after);
			const tr = state.tr.insert(at, nodes);
			const first = nodes[0];
			tr.setSelection(first.isTextblock ? TextSelection.create(tr.doc, at + 1 + first.content.size) : NodeSelection.create(tr.doc, at));
			dispatch(tr.setMeta(MOVED_RANGE, { from: after, to: after + nodes.length, start: c.start } satisfies MovedRange).scrollIntoView());
		}
		return true;
	};

/** An empty paragraph above the block at `pos`, or below it and its nested blocks, with the caret in it. */
export const insertParagraph =
	(pos: number, where: 'above' | 'below'): Command =>
	(state, dispatch) => {
		const found = blockSet(state.doc, [pos]);
		if (!found) return false;
		const { container: c, indices } = found;
		const block = blockIn(c, indices[0])!;
		if (dispatch) {
			const at = where === 'above' ? block.pos : posOf(c, groupEnd(c.node, block.index));
			const { paragraph } = state.schema.nodes;
			const tr = state.tr.insert(at, paragraph.create(keepDepth(paragraph, depthOf(block.node))));
			tr.setSelection(TextSelection.create(tr.doc, at + 1));
			dispatch(tr.scrollIntoView());
		}
		return true;
	};

/**
 * Deletes these blocks (starts). A block nested under one that isn't among them stays, a level
 * out for each parent that went. An emptied container (the page, a quote) keeps one empty paragraph.
 */
export const deleteBlocks =
	(positions: number[]): Command =>
	(state, dispatch) => {
		const found = blockSet(state.doc, positions);
		if (!found) return false;
		if (dispatch) {
			const { container: c, indices } = found;
			const starts = blockStarts(c);
			const gone = indices.map((i) => ({ from: starts[i], to: starts[i] + c.node.child(i).nodeSize }));
			const tr = state.tr;
			deleteBlockRanges(tr, c, gone);
			outdentSurvivingListChildren(tr, state.doc, gone, 0);
			const now = containerFrom(tr, c.start);
			const near = Math.min(indices[0], now.node.childCount - 1);
			tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(posOf(now, near) + 1, tr.doc.content.size))));
			dispatch(tr.scrollIntoView());
		}
		return true;
	};

/** What a block can be turned into from its menu, in the `/` menu's ids, with the key that turns the caret's block (or the selected blocks) into it. */
export const TURN_INTO = [
	{ id: 'text', label: 'Text', icon: 'lucide:pilcrow', key: 'Mod-Alt-0' },
	{ id: 'h1', label: 'Heading 1', icon: 'lucide:heading-1', key: 'Mod-Alt-1' },
	{ id: 'h2', label: 'Heading 2', icon: 'lucide:heading-2', key: 'Mod-Alt-2' },
	{ id: 'h3', label: 'Heading 3', icon: 'lucide:heading-3', key: 'Mod-Alt-3' },
	{ id: 'bullet', label: 'Bulleted list', icon: 'lucide:list', key: 'Mod-Alt-5' },
	{ id: 'ordered', label: 'Numbered list', icon: 'lucide:list-ordered', key: 'Mod-Alt-6' },
	{ id: 'todo', label: 'To-do list', icon: 'lucide:list-todo', key: 'Mod-Alt-4' },
	{ id: 'toggle', label: 'Toggle', icon: 'lucide:list-collapse', key: 'Mod-Alt-7' },
	{ id: 'quote', label: 'Quote', icon: 'lucide:quote', key: 'Mod-Shift->' },
	{ id: 'code', label: 'Code block', icon: 'lucide:square-code', key: 'Mod-Alt-8' },
] as const;
export type BlockKind = (typeof TURN_INTO)[number]['id'];

/** The node each kind is made of, by that node's name. */
const KIND_NODE: Record<BlockKind, string> = {
	text: 'paragraph',
	h1: 'heading',
	h2: 'heading',
	h3: 'heading',
	bullet: 'flat_list_item',
	ordered: 'flat_list_item',
	todo: 'flat_list_item',
	toggle: 'toggle',
	quote: 'blockquote',
	code: 'code_block',
};

/**
 * TURN_INTO's rows this editor can make: the schema has the kind's node (no Toggle without
 * toggles, no Code block without code blocks), and, given the `/` menu's row ids, the `/` menu
 * offers it too (an editor that leaves To-do list out of its `/` menu, its list node shared with
 * bullets, leaves it out of Turn into). An empty `/` menu filters nothing.
 */
export const turnIntoFor = (schema: Schema, slashIds?: Iterable<string>) => {
	const offered = slashIds ? new Set(slashIds) : null;
	return TURN_INTO.filter((t) => !!schema.nodes[KIND_NODE[t.id]] && (!offered?.size || offered.has(t.id)));
};

/** What a block is now, in TURN_INTO's ids; null for a picture, a clip, a divider. */
export function blockKind(node: PMNode): BlockKind | null {
	const name = node.type.name;
	if (isFlatListItem(node)) return flatKind(node);
	if (name === 'heading') return `h${Math.min(3, Math.max(1, Number(node.attrs.level)))}` as BlockKind;
	if (name === 'blockquote') return 'quote';
	if (name === 'toggle') return 'toggle';
	if (name === 'code_block') return 'code';
	if (name === 'paragraph') return 'text';
	return null;
}

/** A text block as another kind, keeping its text (and its marks, except in code). */
function turned(node: PMNode, kind: Exclude<BlockKind, 'quote'>): PMNode {
	const schema = node.type.schema;
	const { nodes } = schema;
	const text = node.textBetween(0, node.content.size, '', (leaf) => (leaf.type.name === 'hard_break' ? '\n' : (leaf.type.spec.leafText?.(leaf) ?? '')));
	const plain = () => (text ? schema.text(text) : null);
	// What every block carries (its colour; block-ids gives the id back) stays through the turn.
	const kept = keptBlockAttrs(node);
	if (kind === 'code') return nodes.code_block.create(kept, plain());
	if (kind === 'toggle') return turnedToggle(node, [], kept);
	const content = node.type === nodes.code_block ? plain() : node.content;
	const make = (type: typeof nodes.paragraph, own: Record<string, unknown> | null) => {
		const attrs = { ...kept, ...own };
		try {
			return type.createChecked(attrs, content);
		} catch {
			return type.create(attrs, plain());
		}
	};
	if (kind === 'text') return make(nodes.paragraph, null);
	if (kind === 'h1' || kind === 'h2' || kind === 'h3') {
		// A heading that changes level keeps its attribute block (its `{#id}`).
		const block = node.type === nodes.heading ? node.attrs.attributes : null;
		return make(nodes.heading, { level: Number(kind[1]), ...(block && { attributes: block }) });
	}
	const list = isFlatListItem(node);
	return make(nodes.flat_list_item, { kind, depth: depthOf(node), checked: kind === 'todo' && list ? !!node.attrs.checked : false });
}

/** A text block as a toggle, its text the summary (plain text from code), with these blocks inside. */
function turnedToggle(node: PMNode, body: PMNode[], kept: Record<string, unknown>, depth = depthOf(node)): PMNode {
	const { schema } = node.type;
	const { toggle, toggle_summary: head } = schema.nodes;
	const text = !node.type.spec.code && head.validContent(node.content) ? node.content : node.textContent ? schema.text(node.textContent) : null;
	return toggle.create(keepDepth(toggle, depth, kept), [head.create(null, text), ...body]);
}

/**
 * A toggle's summary and blocks as `kind`: the summary turned, its blocks nested under it (as Notion
 * turns a toggle into text); as a quote, the summary its first line and the blocks after it.
 */
function untoggled(node: PMNode, kind: BlockKind): PMNode[] {
	const { nodes } = node.type.schema;
	const base = depthOf(node);
	const kept = keptBlockAttrs(node);
	if (kind === 'quote') {
		const inside: PMNode[] = [nodes.paragraph.create(null, node.firstChild!.content)];
		node.forEach((child, _o, i) => i > 0 && inside.push(child));
		return [nodes.blockquote.create(keepDepth(nodes.blockquote, base, kept), inside)];
	}
	const line = nodes.paragraph.create(keepDepth(nodes.paragraph, base, kept), node.firstChild!.content);
	const body: PMNode[] = [];
	node.forEach((child, _o, i) => i > 0 && body.push(withDepth(child, base + 1 + depthOf(child))));
	return [turned(line, kind), ...body];
}

/**
 * Turns these blocks (starts) into `kind`: text blocks change type and keep their text; a quote's
 * blocks come out of it (or go into one each); pictures, clips and dividers stay as they are. Each
 * keeps its depth, and the blocks settle under the block above afterwards.
 */
export const turnBlocksInto =
	(positions: number[], kind: BlockKind): Command =>
	(state, dispatch) => {
		const found = blockSet(state.doc, positions);
		if (!found) return false;
		const { container: c } = found;
		const { nodes } = state.schema;
		const all = found.indices;
		// Several blocks: only those at the first one's depth turn; blocks nested under them stay as they are.
		const depth = rowOf(c.node.child(all[0])).depth;
		const set = all.filter((i) => rowOf(c.node.child(i)).depth === depth);
		const starts = blockStarts(c);
		// A kind this schema has no node for (a toggle without the toggle extension) changes nothing.
		if (!nodes[KIND_NODE[kind]]) return false;
		const tr = state.tr;
		let changed = false;
		for (const i of [...set].reverse()) {
			const node = c.node.child(i);
			const from = starts[i];
			let next: PMNode[] | null = null;
			if (node.type.name === 'toggle') {
				if (kind === 'toggle') continue;
				next = untoggled(node, kind);
			} else if (node.type === nodes.blockquote) {
				if (kind === 'quote') continue;
				if (kind === 'toggle' && node.firstChild!.isTextblock) {
					// A quote as a toggle: its first line the summary, the rest inside.
					const body: PMNode[] = [];
					node.forEach((child, _o, n) => n > 0 && body.push(child));
					next = [turnedToggle(node.firstChild!, body, keptBlockAttrs(node), depthOf(node))];
				} else {
					// Its lines come out at the quote's depth, each as far under it as it was in the quote.
					const base = depthOf(node);
					next = [];
					node.forEach((child) => next!.push(withDepth(child.isTextblock ? turned(child, kind as Exclude<BlockKind, 'quote'>) : child, base + depthOf(child))));
				}
			} else if (node.isTextblock) {
				if (blockKind(node) === kind) continue;
				// A quote takes the block's depth; its line starts at the top of the quote.
				next = [kind === 'quote' ? nodes.blockquote.create(keepDepth(nodes.blockquote, depthOf(node)), withDepth(turned(node, 'text'), 0)) : turned(node, kind)];
			}
			if (!next) continue;
			tr.replaceWith(from, from + node.nodeSize, next);
			changed = true;
		}
		if (!changed) return false;
		if (dispatch) {
			// Blocks turned settle under the block above, and so do the blocks nested under them: every
			// run of blocks that nest from the first turned block on.
			const lastIndex = set[set.length - 1];
			const last = tr.mapping.map(starts[lastIndex] + c.node.child(lastIndex).nodeSize, -1);
			const now = containerFrom(tr, c.start);
			const end = tr.doc.resolve(Math.min(last, c.start + now.node.content.size)).index(now.depth);
			for (let j = set[0]; j <= end && j < now.node.childCount; j++) if (j === set[0] || !nests(now.node.child(j - 1))) settleFrom(tr, c.start, j);
			dispatch(tr.scrollIntoView());
		}
		return true;
	};
