/**
 * Quotes in Markdown: `> ` before each line of the blocks inside, which are read as a page's are.
 */
import type { MarkdownRules } from '../../core/markdown';

const QUOTE = /^ {0,3}>/;

export const quoteMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'quote',
			// 50: after a callout's (55), which is a quote that starts with `[!NOTE]`.
			priority: 50,
			starts: (lines, at) => QUOTE.test(lines[at]),
			parse(lines, at, md) {
				const inner: string[] = [];
				let i = at;
				for (; i < lines.length && QUOTE.test(lines[i]); i++) inner.push(lines[i].replace(/^ {0,3}> ?/, ''));
				const blocks = md.blocks(inner);
				const { blockquote, paragraph } = md.schema.nodes;
				return { node: blockquote.create(null, blocks.length ? blocks : [paragraph.create()]), lines: i - at };
			},
		},
	],
	write: {
		blockquote: (node, md) =>
			md
				.blocks(node)
				.split('\n')
				.map((l) => (l ? `> ${l}` : '>'))
				.join('\n'),
	},
};
