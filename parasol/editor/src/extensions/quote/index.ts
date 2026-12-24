/**
 * Quotes: a block holding blocks. `" ` as you type, ⌘⇧>, the `/` menu; Enter lifts the rest out;
 * Backspace leaves one and joins the block after one into it (backspace.ts); Tab stays in it.
 *
 * `size`: Default (null) or Large, a pull quote, set from the block menu's Quote size (as Notion's).
 * Markdown has no size, so a quote is written without it (as a block's color is).
 */
import { wrapIn } from 'prosemirror-commands';
import type { Extension } from '../../core/extension';
import { quoteMarkdown } from './markdown';
import { toBlock } from '../list';
import { backspaceAtQuoteStart, inQuote, joinIntoQuoteAbove } from './backspace';
import { exitEmptyBlockquote, quoteRule } from './commands';

export { exitEmptyBlockquote, quoteSizeOf, setQuoteSize, type QuoteSize } from './commands';
export { backspaceAtQuoteStart, inQuote, joinIntoQuoteAbove } from './backspace';

export const quote: Extension = {
	name: 'quote',
	markdown: quoteMarkdown,
	requires: ['paragraph'],
	nodes: {
		blockquote: {
			content: 'block+',
			group: 'block',
			// Its lines are blocks as the page's are: they move, nest, number and select in it (model/blocks.ts).
			container: true,
			defining: true,
			isolating: true, // Prevent adjacent blockquotes from merging
			attrs: { size: { default: null } },
			parseDOM: [{ tag: 'blockquote', getAttrs: (dom: HTMLElement) => ({ size: dom.getAttribute('data-size') === 'large' ? 'large' : null }) }],
			toDOM: (node) => ['blockquote', node.attrs.size === 'large' ? { 'data-size': 'large' } : {}, 0],
		},
	},
	commands: ({ schema }) => ({
		'quote.wrap': { run: wrapIn(schema.nodes.blockquote), label: 'Quote', keys: ['Mod-Shift->'] },
	}),
	keys: () => ({
		'Mod-Shift->': { run: 'quote.wrap' },
		// 10, the text-block band (a quote's Enter acts on the paragraph in it): after lists (50), mutually exclusive with headings' and code's.
		Enter: { run: exitEmptyBlockquote, priority: 10 },
		Backspace: [
			// 60: the block after a quote joins it before its own Backspace (a list row's 50) would turn it to text.
			{ run: joinIntoQuoteAbove, priority: 60 },
			// 10, the text-block band: after a list row (50) or an empty heading (10, listed first) turns into a paragraph.
			{ run: backspaceAtQuoteStart, priority: 10 },
		],
		// 50, the containers band: after a list row's Tab (50, listed first); taken so focus stays in the editor.
		Tab: { run: inQuote, priority: 50 },
		'Shift-Tab': { run: inQuote, priority: 50 },
	}),
	inputRules: () => [quoteRule()],
	slashItems: ({ schema }) => [{ id: 'quote', group: 'Basic', icon: 'lucide:quote', label: 'Quote', hint: '"', words: 'blockquote', aliases: ['bq'], run: toBlock(wrapIn(schema.nodes.blockquote)) }],
};
