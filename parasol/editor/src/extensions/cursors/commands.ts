/**
 * ↑ ↓ on a selected block (a picture, a clip, a divider, a page block), as in Notion: ↓ puts the
 * caret at the start of the next block, or selects it when it holds no text; ↑ goes to the end of
 * the block above the same way. Left to themselves, the gap cursor's keys stop first
 * in the gap between two such blocks, a caret drawn nowhere.
 *
 * At the page's top or bottom it leaves the key alone: ↑ to the title (page-title), ↓ to the gap
 * cursor's place under a last picture, where a line can be started.
 *
 * Home and End on a Mac (`toBlockEdge`): a Mac browser scrolls
 * the page and leaves the caret, so they go to the start or end of the caret's block (with Shift,
 * the selection grows to it). Elsewhere the browser's own (to the line's edge) is better.
 */
import { NodeSelection, Selection, TextSelection, type Command } from 'prosemirror-state';

export function arrowPastSelectedBlock(dir: -1 | 1): Command {
	return function pastSelectedBlock(state, dispatch) {
		const sel = state.selection;
		if (!(sel instanceof NodeSelection) || !sel.node.isBlock) return false;
		const next = Selection.findFrom(dir > 0 ? sel.$to : sel.$from, dir);
		if (!next) return false;
		dispatch?.(state.tr.setSelection(next).scrollIntoView());
		return true;
	};
}

export function toBlockEdge(edge: 'start' | 'end', extend = false): Command {
	return function blockEdge(state, dispatch) {
		const sel = state.selection;
		if (!onMac() || !(sel instanceof TextSelection) || !sel.$head.parent.isTextblock) return false;
		const target = edge === 'start' ? sel.$head.start() : sel.$head.end();
		dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, extend ? sel.anchor : target, target)).scrollIntoView());
		return true;
	};
}

const onMac = () => typeof navigator !== 'undefined' && /Mac|iP(hone|[oa]d)/.test(navigator.platform);

/**
 * Alt+← and Alt+→ off a Mac: to the previous or next word in the block, as on a Mac, instead of the
 * browser's Back and Forward (which would leave the page). A Mac's own word moves are left alone.
 */
export const wordMove =
	(dir: -1 | 1): Command =>
	(state, dispatch) => {
		if (onMac()) return false;
		const { $head } = state.selection;
		if (!$head.parent.inlineContent) return false;
		// One character a position: an inline node is one, as in the document.
		const text = $head.parent.textBetween(0, $head.parent.content.size, undefined, '￼');
		let at = $head.parentOffset;
		const space = (i: number) => /\s/.test(text[i]);
		if (dir < 0) {
			while (at > 0 && space(at - 1)) at--;
			while (at > 0 && !space(at - 1)) at--;
		} else {
			while (at < text.length && !space(at)) at++;
			while (at < text.length && space(at)) at++;
		}
		if (dispatch) dispatch(state.tr.setSelection(TextSelection.create(state.doc, $head.start() + at)).scrollIntoView());
		return true;
	};
