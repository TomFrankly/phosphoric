/**
 * Moving blocks from the keyboard (⌥⇧↑ ⌥⇧↓), and keeping a moved box selection selected (the
 * grip's drag uses it too). Bound whether or not the grip is shown.
 */
import type { Command, Transaction } from 'prosemirror-state';
import { containerAt, posOf } from '../../model/blocks';
import { moveBlocks, MOVED_RANGE, type MovedRange, type MoveDirection } from '../block-commands';
import { selectedBlocks, withBlockSelection } from '../box-select';

/** The blocks a move left at its MOVED_RANGE, box-selected in the same change. */
export function keepBoxed(tr: Transaction): Transaction {
	const moved = tr.getMeta(MOVED_RANGE) as MovedRange | undefined;
	if (!moved) return tr;
	const c = containerAt(tr.doc.resolve(moved.start));
	const positions: number[] = [];
	for (let i = moved.from; i < moved.to && i < c.node.childCount; i++) positions.push(posOf(c, i));
	return withBlockSelection(tr, positions);
}

/** ⌥⇧↑ ⌥⇧↓: the box-selected blocks a step (still selected), else the block holding the caret. */
export const moveSelectedBlocks =
	(dir: MoveDirection): Command =>
	(state, dispatch) => {
		const boxed = selectedBlocks(state);
		if (!boxed.length) return moveBlocks(dir)(state, dispatch);
		return moveBlocks(dir, boxed)(state, dispatch && ((tr) => dispatch(keepBoxed(tr))));
	};
