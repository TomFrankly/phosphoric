/**
 * What a grip drag does when it lands: the dragged blocks (their starts, in one
 * container, with the blocks nested under them) go to a place between two blocks of any
 * container (the page, a quote; model/blocks.ts), at a list depth the pointer picked; with Alt they are copied instead.
 * One transaction, so one undo step. A move keeps the blocks' ids; a copy gets new ones
 * (model/ids.ts does both after the change).
 *
 * Pure state in, transaction out, so the rules are tested without a pointer (drop.test.ts); the
 * pointer side is target.ts. The depth is clamped between the row below − 1 and the row
 * above + 1. A drop into a quote never goes above the quote's first block.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { blockSet, blockStarts, containerAt, type Container } from '../../model/blocks';
import { keepSelectionIn, settleDroppedListDepths, settleFrom, withGroups } from '../block-commands';
import { withBlockSelection } from '../box-select';
import { atomic } from '../history';
import { depthOf, isChildless, nests, withDepth } from '../../model/depth';
import { dropBeside, emptying, takeEmptied, type BesideTarget } from './beside';

/**
 * Where dragged blocks land: `at`, a position between two blocks of a container (that
 * container's child `index` then), and the depth the first block takes (null: as it is, settled
 * under the block above). With `beside`, `at` is the start of a block or a column instead,
 * and the blocks land as a column on that side of it (beside.ts).
 */
export type DropTarget = { at: number; depth: number | null; beside?: BesideTarget['side'] };

/** The depths a block may take at a drop: from `min` to `max`, both inclusive. */
export type DepthRange = { min: number; max: number };

/** The dragged blocks: their container, their indices there (with the blocks nested under them) and nodes. */
function dragged(doc: PMNode, positions: Iterable<number>): { c: Container; set: number[] } | null {
	const found = blockSet(doc, positions);
	return found && { c: found.container, set: withGroups(found.container.node, found.indices) };
}

/** The blocks around a drop, with the dragged ones taken out (they leave before they land). */
function neighbours(doc: PMNode, from: { c: Container; set: number[] } | null, at: number): { prev: PMNode | null; next: PMNode | null } {
	const $at = doc.resolve(at);
	const c = containerAt($at);
	const index = $at.index(c.depth);
	// Only when the drop is in the blocks' own container do they leave from around it.
	const gone = from && from.c.start === c.start ? new Set(from.set) : new Set<number>();
	let p = index - 1;
	while (p >= 0 && gone.has(p)) p--;
	let n = index;
	while (n < c.node.childCount && gone.has(n)) n++;
	return { prev: p >= 0 ? c.node.child(p) : null, next: n < c.node.childCount ? c.node.child(n) : null };
}

/**
 * The depths the first dragged block (of these starts) may take at `at`: up to the block above + 1
 * (a plain heading's own depth: only a toggle heading takes children, as in Notion), down to the block below − 1.
 */
export function dropDepths(doc: PMNode, positions: Iterable<number>, at: number): DepthRange {
	const { prev, next } = neighbours(doc, dragged(doc, positions), at);
	const max = prev ? depthOf(prev) + (isChildless(prev) ? 0 : 1) : 0;
	const min = next && nests(next) ? Math.max(0, depthOf(next) - 1) : 0;
	return { min: Math.min(min, max), max };
}

/** `depth` held between the range's ends. */
export const clampDepth = (depth: number, range: DepthRange) => Math.max(range.min, Math.min(range.max, depth));

/** True when the blocks follow each other with none between. */
const contiguous = (set: number[]) => set.every((i, k) => k === 0 || i === set[k - 1] + 1);

/**
 * True when a move to `target` would change nothing: the blocks' own place, at their own depth.
 * A copy always changes something.
 */
export function dropsInPlace(doc: PMNode, positions: Iterable<number>, target: DropTarget): boolean {
	if (target.beside) return false;
	const from = dragged(doc, positions);
	if (!from || !contiguous(from.set)) return false;
	const { c, set } = from;
	const $at = doc.resolve(target.at);
	if ($at.depth !== c.depth || $at.start(c.depth) !== c.start) return false;
	const to = $at.index(c.depth);
	if (to < set[0] || to > set[set.length - 1] + 1) return false;
	const first = c.node.child(set[0]);
	return target.depth === null || !nests(first) || depthOf(first) === target.depth;
}

/** The dragged nodes moved by as much as the first one's depth changed. */
function atDepth(nodes: PMNode[], depth: number | null): PMNode[] {
	const first = nodes[0];
	if (depth === null || !nests(first)) return nodes;
	const shift = depth - depthOf(first);
	return shift ? nodes.map((n) => withDepth(n, Math.max(0, depthOf(n) + shift))) : nodes;
}

export interface DropOptions {
	/** Alt: copies go to the target and the blocks stay where they are. */
	copy?: boolean;
	/** Box-select the landed blocks (the drag was of a box selection). */
	select?: boolean;
}

/**
 * Moves (or copies) these blocks (starts), with the blocks nested under them, to `target`. Null
 * when that changes nothing. A selection inside a moved block goes with it.
 */
export function dropBlocks(state: EditorState, positions: Iterable<number>, target: DropTarget, options: DropOptions = {}): Transaction | null {
	const { doc } = state;
	const from = dragged(doc, positions);
	if (!from) return null;
	if (target.beside) return dropBeside(state, from, { at: target.at, side: target.beside }, options);
	if (!options.copy && dropsInPlace(doc, positions, target)) return null;
	const all = blockStarts(from.c);
	const starts = from.set.map((i) => all[i]);
	const nodes = from.set.map((i) => from.c.node.child(i));
	// Never into a block that is itself being dragged (a quote among them).
	if (starts.some((s, k) => target.at > s && target.at < s + nodes[k].nodeSize)) return null;
	const tr = state.tr;
	// A quote whose every line is dragged out goes with them (normalize.ts removes an empty container too).
	const emptied = !options.copy && emptying(from);
	if (emptied) takeEmptied(tr, from.c);
	else if (!options.copy) for (let k = starts.length - 1; k >= 0; k--) tr.delete(starts[k], starts[k] + nodes[k].nodeSize);
	const at = tr.mapping.map(target.at);
	const c = containerAt(tr.doc.resolve(at));
	const index = tr.doc.resolve(at).index(c.depth);
	const placed = settleDroppedListDepths(atDepth(nodes, target.depth), index > 0 ? c.node.child(index - 1) : null);
	tr.insert(at, placed);
	settleFrom(tr, c.start, index + placed.length);
	if (!options.copy) keepSelectionIn(state, tr, starts, nodes, at);
	if (options.select) {
		const landed: number[] = [];
		let pos = at;
		for (const node of placed) landed.push(pos), (pos += node.nodeSize);
		withBlockSelection(tr, landed);
	}
	if (tr.doc.eq(doc)) return null;
	return atomic(tr, options.copy ? 'Duplicate blocks' : 'Move blocks').scrollIntoView();
}
