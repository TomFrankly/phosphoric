/**
 * A drop beside a block or a column: the dragged blocks leave their place and land
 * as a column, beside a column of a list (a new column there) or beside any other block (the two
 * become a column list). One transaction, so one undo step. A column every block of which is
 * dragged out goes with them (drop.ts's rule for any container); the normalizer then unwraps a
 * list left with one column. Pure state in, transaction out (behaviour/columns.test.ts); the
 * pointer side is columns.ts.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { blockStarts, type Container } from '../../model/blocks';
import { keepsEmpty } from '../../model/normalize';
import { keepSelectionIn } from '../block-commands';
import { withBlockSelection } from '../box-select';
import { blocksFitColumn, isColumn, placeBeside, type Side } from '../columns';
import { atomic } from '../history';

/** A drop beside a node: `at` is the start of the block or column to land beside, on `side`. */
export type BesideTarget = { at: number; side: Side };

/** What drop.ts found was dragged: the container, and the indices there with their nested blocks. */
export type Dragged = { c: Container; set: number[] };

/** True when every block of the container is dragged (and it would go with them). */
export const emptying = (from: Dragged) => from.c.depth > 0 && from.set.length === from.c.node.childCount;

/** Takes an emptied container out whole, or leaves an empty line in one that stays (`keepsEmpty`: a callout with a title). */
export function takeEmptied(tr: Transaction, c: Container) {
	if (keepsEmpty(c.node)) tr.replaceWith(c.start, c.start + c.node.content.size, tr.doc.type.schema.nodes.paragraph.create());
	else tr.delete(c.start - 1, c.start - 1 + c.node.nodeSize);
}

/**
 * True when landing beside `target` changes nothing: every block of a column dragged to that
 * column's own edge, or to the edge of the column next to it that faces it.
 */
export function besideInPlace(doc: PMNode, from: Dragged, target: BesideTarget): boolean {
	if (!emptying(from) || !isColumn(from.c.node)) return false;
	const own = from.c.start - 1;
	if (target.at === own) return true;
	const node = doc.nodeAt(target.at);
	if (!isColumn(node)) return false;
	const $at = doc.resolve(target.at);
	if ($at.start() !== doc.resolve(own).start()) return false;
	const step = $at.index() - doc.resolve(own).index();
	return (step === 1 && target.side === 'left') || (step === -1 && target.side === 'right');
}

/** Moves (or copies) the dragged blocks beside `target`. Null when that can't be or changes nothing. */
export function dropBeside(state: EditorState, from: Dragged, target: BesideTarget, options: { copy?: boolean; select?: boolean } = {}): Transaction | null {
	const { doc } = state;
	const all = blockStarts(from.c);
	const starts = from.set.map((i) => all[i]);
	const nodes = from.set.map((i) => from.c.node.child(i));
	if (!doc.nodeAt(target.at) || !blocksFitColumn(state.schema, nodes)) return null;
	// Never beside a dragged block, nor beside anything inside one.
	if (starts.some((s, k) => target.at >= s && target.at < s + nodes[k].nodeSize)) return null;
	if (!options.copy && besideInPlace(doc, from, target)) return null;
	const tr = state.tr;
	if (!options.copy) {
		if (emptying(from)) takeEmptied(tr, from.c);
		else for (let k = starts.length - 1; k >= 0; k--) tr.delete(starts[k], starts[k] + nodes[k].nodeSize);
	}
	const landed = placeBeside(tr, nodes, tr.mapping.map(target.at), target.side);
	if (!landed.length) return null;
	if (!options.copy) keepSelectionIn(state, tr, starts, nodes, landed[0]);
	if (options.select) withBlockSelection(tr, landed);
	return atomic(tr, options.copy ? 'Duplicate blocks' : 'Move blocks').scrollIntoView();
}
