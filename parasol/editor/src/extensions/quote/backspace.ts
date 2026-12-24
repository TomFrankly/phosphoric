/**
 * Backspace in and around a quote. At the start of a quote's first line: an empty only line
 * unwraps the quote, an empty first line goes (the caret to the next), and a line with text leaves
 * the quote as text (Notion turns a quote into text). At the start of the block after a quote, its
 * text joins the quote's last line.
 */
import { TextSelection, type Command } from 'prosemirror-state';
import { depthOf } from '../../model/depth';
import { applyChildOutdenting, collectChildrenToOutdent } from '../list';

/** Backspace at the start of a paragraph that is a quote's first line. */
export const backspaceAtQuoteStart: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	if (!empty || $from.parentOffset !== 0 || $from.depth < 2) return false;
	const line = $from.parent;
	const quote = $from.node(-1);
	if (line.type !== state.schema.nodes.paragraph || quote.type !== state.schema.nodes.blockquote) return false;
	if ($from.index(-1) !== 0) return false;
	if (!dispatch) return true;

	const quotePos = $from.before(-1);
	const linePos = $from.before();
	const tr = state.tr;
	if (!line.content.size && quote.childCount === 1) {
		tr.replaceWith(quotePos, quotePos + quote.nodeSize, line);
		tr.setSelection(TextSelection.create(tr.doc, quotePos + 1));
	} else if (!line.content.size) {
		tr.delete(linePos, linePos + line.nodeSize);
		tr.setSelection(TextSelection.near(tr.doc.resolve(linePos), 1));
	} else {
		// The line goes out above the quote (quotes are isolating, so ProseMirror's lift won't).
		const rest = quote.content.cut(line.nodeSize);
		tr.replaceWith(quotePos, quotePos + quote.nodeSize, rest.size ? [line, quote.copy(rest)] : [line]);
		tr.setSelection(TextSelection.create(tr.doc, quotePos + 1));
	}
	dispatch(tr.scrollIntoView());
	return true;
};

/**
 * Backspace at the start of a text block right after a quote: its text joins the quote's last
 * line (a list row's children move up, as the row is gone). Not taken when the quote ends in
 * something other than a line of text.
 */
export const joinIntoQuoteAbove: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	if (!empty || $from.parentOffset !== 0 || $from.depth < 1) return false;
	const block = $from.parent;
	if (!block.isTextblock || block.type.spec.code) return false;
	const index = $from.index(-1);
	const above = index > 0 ? $from.node(-1).child(index - 1) : null;
	if (above?.type !== state.schema.nodes.blockquote) return false;
	// A block nested under the quote goes out a level first (the nest extension's Backspace).
	if (depthOf(block) > depthOf(above)) return false;

	// The quote's last line, however deep (a quote in a quote).
	let last = above.lastChild;
	let end = $from.before() - 1; // the end of the quote's content
	while (last?.type === state.schema.nodes.blockquote) {
		end -= 1;
		last = last.lastChild;
	}
	if (!last?.isTextblock || last.type.spec.code || !last.type.validContent(last.content.append(block.content))) return false;
	if (!dispatch) return true;

	const joinAt = end - 1; // the end of the last line's text
	const blockPos = $from.before();
	const tr = state.tr;
	const children = collectChildrenToOutdent(state.doc, blockPos, block);
	tr.delete(blockPos, blockPos + block.nodeSize);
	if (block.content.size) tr.insert(joinAt, block.content);
	applyChildOutdenting(tr, children);
	tr.setSelection(TextSelection.create(tr.doc, joinAt));
	dispatch(tr.scrollIntoView());
	return true;
};

/** Tab in a quote is taken, so focus doesn't leave the editor mid-quote. */
export const inQuote: Command = (state) => {
	const { $from } = state.selection;
	for (let d = $from.depth; d > 0; d--) if ($from.node(d).type === state.schema.nodes.blockquote) return true;
	return false;
};
