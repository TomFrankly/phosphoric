/**
 * Enter inside a quote lifts the rest of the quote out, instead of nesting another paragraph in
 * it; an empty line leaves the quote without staying behind. And `" ` makes one (Notion's; `> `
 * makes a toggle).
 */
import { InputRule } from 'prosemirror-inputrules';
import { ruleRefused } from '../../core/input-rules';
import { Fragment, type Node } from 'prosemirror-model';
import { TextSelection, type Command } from 'prosemirror-state';
import { findWrapping } from 'prosemirror-transform';
import { depthOf, keepDepth, withDepth } from '../../model/depth';
import { outdentWhenLeavingFlatList } from '../list';

export const exitEmptyBlockquote: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	if (!empty) return false;
	const { paragraph, blockquote: quoteType } = state.schema.nodes;
	if ($from.parent.type !== paragraph) return false;

	let quoteDepth = -1;
	for (let d = $from.depth; d > 0; d--) {
		if ($from.node(d).type === quoteType) {
			quoteDepth = d;
			break;
		}
	}
	// A line of a quote's own: in columns or a toggle inside the quote, Enter is theirs.
	if (quoteDepth === -1 || $from.depth !== quoteDepth + 1) return false;
	if (!dispatch) return true;

	const quote = $from.node(quoteDepth);
	const quotePos = $from.before(quoteDepth);
	const inner = $from.node(quoteDepth + 1);
	const index = $from.index(quoteDepth);
	// The caret's offset in its line (the line is the paragraph, a child of the quote).
	const offset = $from.pos - $from.start(quoteDepth + 1);

	// What stays: the lines above, and this line's text before the caret (an empty line doesn't stay behind).
	const kept: Node[] = [];
	for (let i = 0; i < index; i++) kept.push(quote.child(i));
	if (inner.content.size) kept.push(inner.type.create(inner.attrs, inner.content.cut(0, offset)));
	// What leaves: the text after the caret, as a paragraph, then every later line.
	// They leave at the quote's depth, the lines' own depths on top of it.
	const base = depthOf(quote);
	const out: Node[] = [paragraph.create(keepDepth(paragraph, base), inner.content.cut(offset))];
	for (let i = index + 1; i < quote.childCount; i++) out.push(withDepth(quote.child(i), depthOf(quote.child(i)) + base));

	const wrapped = kept.length ? [quote.copy(Fragment.from(kept))] : [];
	const tr = state.tr.replaceWith(quotePos, quotePos + quote.nodeSize, [...wrapped, ...out]);
	const caret = quotePos + (wrapped[0]?.nodeSize ?? 0) + 1;
	tr.setSelection(TextSelection.near(tr.doc.resolve(caret), 1));
	dispatch(tr.scrollIntoView());
	return true;
};

// " → quote. Smart typing (-10) has already curled a `"` at a line's start by the time the space
// comes, so either quote mark counts.
export const quoteRule = () =>
	new InputRule(/^["“]\s$/, (state, _match, start, end) => {
		if (ruleRefused(state, start, end)) return null;
		let tr = state.tr.delete(start, end);
		const range = tr.doc.resolve(start).blockRange();
		const wrapping = range && findWrapping(range, state.schema.nodes.blockquote);
		if (!range || !wrapping) return null;
		tr = tr.wrap(range, wrapping);
		outdentWhenLeavingFlatList(tr, state.doc, start);
		return tr;
	});

/** A quote's size: Default (null) or Large, a pull quote. */
export type QuoteSize = 'large' | null;

/** The size of the quote at `pos`, or undefined when no quote starts there. */
export function quoteSizeOf(node: Node | null | undefined): QuoteSize | undefined {
	if (node?.type.name !== 'blockquote') return undefined;
	return node.attrs.size === 'large' ? 'large' : null;
}

/** Sets the quote at `pos` to `size`. */
export const setQuoteSize =
	(pos: number, size: QuoteSize): Command =>
	(state, dispatch) => {
		const node = state.doc.nodeAt(pos);
		if (quoteSizeOf(node) === undefined) return false;
		if (dispatch) dispatch(state.tr.setNodeAttribute(pos, 'size', size));
		return true;
	};
