/**
 * ⌘A as in Notion: the first press selects the text of the block the caret is in; a second
 * press (the block already wholly selected), a press in an empty block, or one with a selection
 * across blocks selects the whole page.
 */
import { selectAll } from 'prosemirror-commands';
import { TextSelection, type Command } from 'prosemirror-state';

export const selectBlockThenAll: Command = (state, dispatch) => {
	const { $from, $to, from, to } = state.selection;
	const block = $from.parent;
	if ($from.sameParent($to) && block.isTextblock && block.content.size > 0) {
		const start = $from.start();
		const end = $from.end();
		if (from !== start || to !== end) {
			if (dispatch) dispatch(state.tr.setSelection(TextSelection.create(state.doc, start, end)));
			return true;
		}
	}
	return selectAll(state, dispatch);
};
