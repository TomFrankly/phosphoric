/**
 * Nesting any block, as Notion: Tab puts the caret's block under the block above with
 * its children, Shift+Tab takes it out a level; Enter on an empty nested line and Backspace at the
 * start of a nested line take it out a level too. List rows have their own keys (extensions/list),
 * which these follow in each key's chain.
 *
 * The depth logic is model/flat.ts's; the keys follow Notion's.
 */
import type { Command, EditorState, Transaction } from 'prosemirror-state';
import { depthOf, nests } from '../../model/depth';
import { changeBlockDepth, changeDepthOf, isFlatListItem, rowContext } from '../list';

/**
 * On a quote's first line at its top (which can't move inside the quote), Tab and Shift+Tab move
 * the quote itself: the line is the quote's own text, as Notion's quote is one block.
 */
const quoteOf = (state: EditorState, action: 'indent' | 'outdent', dispatch?: (tr: Transaction) => void): boolean => {
	const { $from, empty } = state.selection;
	const row = empty ? rowContext($from) : null;
	if (!row || row.index !== 0 || depthOf(row.node) || row.container.type !== state.schema.nodes.blockquote) return false;
	const $quote = state.doc.resolve(row.start - 1);
	return changeDepthOf(state, dispatch, action, { container: $quote.parent, start: $quote.start(), first: $quote.index(), last: $quote.index() });
};

/** Tab: the caret's block (or the blocks a selection covers) one level in, with what's nested under it. */
export const indentBlock: Command = (state, dispatch) => changeBlockDepth(state, dispatch, 'indent') || quoteOf(state, 'indent', dispatch);

/** Shift+Tab: one level out, with what's nested under it. */
export const outdentBlock: Command = (state, dispatch) => changeBlockDepth(state, dispatch, 'outdent') || quoteOf(state, 'outdent', dispatch);

/**
 * Tab and Shift+Tab are kept by the editor in a nested block even when it can't move, so focus
 * doesn't leave mid-outline. A block at the top level lets them go, so Tab from the first line
 * still moves focus on.
 */
export const inNested: Command = (state) => {
	const row = rowContext(state.selection.$from);
	return !!row && depthOf(row.node) > 0;
};

/** The caret's text block when the caret is at its start, nested, and not a list row (those are the list's) or code. */
function nestedLineAtStart(state: Parameters<Command>[0]) {
	const { $from, empty } = state.selection;
	if (!empty || $from.parentOffset !== 0) return null;
	const row = rowContext($from);
	if (!row || !nests(row.node) || isFlatListItem(row.node) || row.node.type.spec.code) return null;
	return depthOf(row.node) > 0 ? row : null;
}

/** Enter on an empty nested paragraph takes it out a level (Notion), as an empty nested list row does. */
export const outdentEmptyNested: Command = (state, dispatch) => {
	const row = nestedLineAtStart(state);
	if (!row || row.node.content.size || row.node.type !== state.schema.nodes.paragraph) return false;
	return outdentBlock(state, dispatch);
};

/** Backspace at the start of a nested text block takes it out a level (Notion), with its children. */
export const outdentAtStart: Command = (state, dispatch) => {
	if (!nestedLineAtStart(state)) return false;
	return outdentBlock(state, dispatch);
};
