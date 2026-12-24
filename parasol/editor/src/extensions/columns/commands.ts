/**
 * The `/` menu's 2 columns and 3 columns: a column list of empty columns in place of
 * the caret's empty line, or after its block, at that block's depth, with the caret in the first
 * column. Not inside a column (unless the schema's columns nest). And setting the widths, which
 * the resize handle does as one undo step.
 */
import type { Node } from 'prosemirror-model';
import { TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { blockAt } from '../../model/blocks';
import { depthOf } from '../../model/depth';
import { atomic } from '../history';
import { columnsAllowedAt, isColumnList, makeColumnList } from './model';

/** A list of `count` empty columns at the caret. */
export const insertColumns =
	(count: number): Command =>
	(state, dispatch) => {
		const { $from } = state.selection;
		const block = blockAt($from);
		if (!block || !columnsAllowedAt(state.doc.resolve(block.pos))) return false;
		if (dispatch) {
			const empty = block.node.isTextblock && block.node.content.size === 0;
			const from = empty ? block.pos : block.pos + block.node.nodeSize;
			const to = block.pos + block.node.nodeSize;
			const list = makeColumnList(state.schema, Array.from({ length: count }, (): Node[] => []), depthOf(block.node));
			const tr = state.tr.replaceWith(from, to, list);
			// Inside the list, its first column, its first block.
			tr.setSelection(TextSelection.create(tr.doc, from + 3));
			dispatch(tr.scrollIntoView());
		}
		return true;
	};

/** The list at `pos` with these widths, as one undo step ("Resize columns"); null if nothing changes. */
export function setWidths(state: EditorState, pos: number, widths: number[]): Transaction | null {
	const list = state.doc.nodeAt(pos);
	if (!list || !isColumnList(list)) return null;
	const tr = state.tr;
	let at = pos + 1;
	list.forEach((column, _o, i) => {
		const width = widths[i];
		if (width !== undefined && width !== column.attrs.width) tr.setNodeMarkup(at, undefined, { ...column.attrs, width });
		at += column.nodeSize;
	});
	return tr.docChanged ? atomic(tr, 'Resize columns') : null;
}
