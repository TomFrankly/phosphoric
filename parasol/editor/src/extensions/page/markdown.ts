/**
 * Page blocks in Markdown: `[Title](page:<id>)` alone on its line, so a reader sees the page's
 * name and the page reads the block back. A page link inside a line stays a link. The title
 * written is the block's copy of it (Markdown has no pages service).
 */
import type { MarkdownRules } from '../../core/markdown';
import { linkAt, unescape } from '../../markdown/syntax';

/** `[Title](page:<id>)` alone on a line, or null. */
function pageLine(line: string): { title: string; page: string } | null {
	const s = line.trim();
	if (!s.startsWith('[')) return null;
	const link = linkAt(s, 0);
	if (!link || link.end !== s.length || !link.href.startsWith('page:')) return null;
	const page = link.href.slice('page:'.length);
	return /^[^\s()]+$/.test(page) ? { title: unescape(link.label), page } : null;
}

export const pageMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'page',
			// 35: a line that is only a page link; after pictures (40), before footnotes (30).
			priority: 35,
			starts: (lines, at) => !!pageLine(lines[at]),
			parse: (lines, at, md) => ({ node: md.schema.nodes.page.create(pageLine(lines[at])!), lines: 1 }),
		},
	],
	write: {
		page: (node) => `[${String(node.attrs.title || 'Untitled').replace(/([\\[\]])/g, '\\$1')}](page:${String(node.attrs.page)})`,
	},
};
