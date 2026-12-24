/**
 * Commands on the block selection (the box-selected blocks, box-select/state.ts), as Notion has
 * them: Escape selects the caret's block, Shift+↑ ↓ past a block's edge selects blocks, a third
 * ⌘A selects every block, ⌘D duplicates (the copies stay selected), Tab and Shift+Tab move the
 * selected list rows a level (all or none), and ⌘⌥0–8 turn the selected blocks into another kind
 * (they stay selected).
 */
import { AllSelection, Selection, TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { blockRange, blockSet, blockStarts, containerAt, posOf } from '../../model/blocks';
import { setDepthChange } from '../../model/flat';
import { blockPosAt, duplicateBlocks, turnBlocksInto, type BlockKind } from '../block-commands';
import { keepBoxed } from '../block-handles';
import { hasBlockSelection, selectBlocksTr, selectedBlocks, withBlockSelection } from '../box-select';
import { rowsOf } from '../list';
import { nests } from '../../model/depth';

/** Escape: the block holding the caret (with its nested rows) becomes the block selection. */
export const selectCaretBlock: Command = (state, dispatch) => {
	const pos = blockPosAt(state);
	if (hasBlockSelection(state) || pos < 0) return false;
	dispatch?.(selectBlocksTr(state, [pos]));
	return true;
};

/**
 * A third ⌘A (the page already all selected): every block of the page. ⌘A with blocks selected:
 * every block of their container, then (all of those already selected) of the one around it.
 */
export const selectEveryBlock: Command = (state, dispatch) => {
	if (!(state.selection instanceof AllSelection) && !hasBlockSelection(state)) return false;
	if (dispatch) {
		const tr = selectBlocksTr(state, everyBlock(state));
		// The text selection goes to a caret, so the page isn't drawn selected twice.
		dispatch(tr.setSelection(Selection.atStart(tr.doc)));
	}
	return true;
};

/** What ⌘A selects: the selected blocks' whole container, or the next one out when that is all selected already. */
function everyBlock(state: EditorState): number[] {
	const { doc } = state;
	const found = blockSet(doc, selectedBlocks(state));
	if (!found || state.selection instanceof AllSelection) return blockStarts({ node: doc, start: 0, depth: 0 });
	let c = found.container;
	if (found.indices.length >= c.node.childCount && c.depth > 0) c = containerAt(doc.resolve(c.start - 1));
	return blockStarts(c);
}

/**
 * Shift+↑ ↓ at the first or last line of a block: once the selection reaches the block's edge
 * (or already runs across blocks), it becomes a block selection of the blocks it covers and the
 * next one that way. Inside a block Shift+arrows select text as usual.
 */
export const extendPastEdge =
	(dir: -1 | 1): Command =>
	(state, dispatch, view) => {
		const sel = state.selection;
		if (!view || hasBlockSelection(state) || !(sel instanceof TextSelection)) return false;
		const { $anchor, $head } = sel;
		if (!$head.parent.isTextblock) return false;
		// The blocks of the innermost container holding both ends (in a quote, the quote's lines).
		const range = blockRange($anchor.pos <= $head.pos ? $anchor : $head, $anchor.pos <= $head.pos ? $head : $anchor);
		if (!range) return false;
		const { container: c } = range;
		const anchor = $anchor.index(c.depth);
		const head = $head.index(c.depth);
		const spans = anchor !== head;
		const atEdge = dir < 0 ? $head.parentOffset === 0 : $head.parentOffset === $head.parent.content.size;
		if (!spans && !atEdge) return false;
		if (!view.endOfTextblock(dir < 0 ? 'up' : 'down')) return false;
		const next = Math.max(0, Math.min(c.node.childCount - 1, head + dir));
		const from = Math.min(anchor, next);
		const to = Math.max(anchor, next);
		const positions: number[] = [];
		for (let i = from; i <= to; i++) positions.push(posOf(c, i));
		dispatch?.(selectBlocksTr(state, positions).setSelection(TextSelection.create(state.doc, $head.pos)));
		return true;
	};

/** ⌘D: copies of the selected blocks after them, selected; with no blocks selected, of the caret's block. */
export const duplicateSelected: Command = (state, dispatch) => {
	const boxed = selectedBlocks(state);
	if (!boxed.length) return duplicateBlocks([blockPosAt(state)])(state, dispatch);
	return duplicateBlocks(boxed)(state, dispatch && ((tr) => dispatch(keepBoxed(tr))));
};

/** Tab and Shift+Tab on selected blocks: every selected block a level (with the blocks nested under it), or none. Always taken. */
export const shiftSelected =
	(action: 'indent' | 'outdent'): Command =>
	(state, dispatch) => {
		const found = blockSet(state.doc, selectedBlocks(state));
		if (!found) return false;
		const { container: c, indices } = found;
		const moves = setDepthChange(rowsOf(c.node), indices, action);
		if (moves && dispatch) {
			const starts = blockStarts(c);
			const tr = state.tr;
			for (const m of moves) {
				const node = c.node.child(m.index);
				if (nests(node)) tr.setNodeMarkup(starts[m.index], undefined, { ...node.attrs, depth: m.depth });
			}
			// The blocks keep their places; a changed node loses its decoration, so select them again.
			dispatch(withBlockSelection(tr, indices.map((i) => starts[i])).scrollIntoView());
		}
		return true;
	};

/** The blocks from child `first` to `last` of the container at `start` in the changed document, selected in the same change. */
function reselect(tr: Transaction, start: number, first: number, last: number): Transaction {
	const c = containerAt(tr.doc.resolve(start));
	const positions: number[] = [];
	for (let i = first; i <= last && i < c.node.childCount; i++) positions.push(posOf(c, i));
	return withBlockSelection(tr, positions);
}

/**
 * Turns these blocks into `kind` (block-commands' turnBlocksInto: only those at the first one's
 * depth); with `keep`, the turned run stays selected (a quote let go of may have become several).
 */
export const turnKeepingSelection =
	(positions: number[], kind: BlockKind, keep: boolean): Command =>
	(state, dispatch) =>
		turnBlocksInto(positions, kind)(
			state,
			dispatch &&
				((tr) => {
					const found = blockSet(state.doc, positions);
					if (!keep || !found) return dispatch(tr);
					const { container: c, indices } = found;
					const grown = containerAt(tr.doc.resolve(c.start)).node.childCount - c.node.childCount;
					dispatch(reselect(tr, c.start, indices[0], indices[indices.length - 1] + grown));
				}),
		);

/** ⌘⌥0–8 with blocks selected: they all turn into `kind` and stay selected. Taken even when nothing changes. */
export const turnSelected =
	(kind: BlockKind): Command =>
	(state: EditorState, dispatch) => {
		const boxed = selectedBlocks(state);
		if (!boxed.length) return false;
		turnKeepingSelection(boxed, kind, true)(state, dispatch);
		return true;
	};
