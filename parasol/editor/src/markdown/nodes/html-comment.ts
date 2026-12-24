/**
 * HTML comments in Markdown, for the html-comment extension's `markdown`: a comment alone on its
 * lines (`<!--more-->`, `<!-- a note -->`, over several lines if it ends its last) is one
 * `html_comment` node holding its source, written back exactly as read.
 */
import type { MarkdownRules } from '../../core/markdown';

export const HTML_COMMENT = 'html_comment';

const OPENS = /^ {0,3}<!--/;

/** How many lines the comment starting at line `at` takes: it must end its last line. 0 when none does. */
export function commentLines(lines: readonly string[], at: number): number {
	if (!OPENS.test(lines[at] ?? '')) return 0;
	for (let i = at; i < lines.length; i++) {
		// The first `-->` ends it (on the first line, after the `<!--`).
		const from = i === at ? lines[i].indexOf('<!--') + 4 : 0;
		const end = lines[i].indexOf('-->', from);
		if (end < 0) continue;
		return lines[i].slice(end + 3).trim() ? 0 : i - at + 1;
	}
	return 0;
}

export const htmlCommentMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'html-comment',
			// 90, with the host directives: before anything that could take a comment's inner lines.
			priority: 90,
			starts: (lines, at) => commentLines(lines, at) > 0,
			parse(lines, at, md) {
				const n = commentLines(lines, at);
				return n ? { node: md.schema.nodes[HTML_COMMENT].create({ source: lines.slice(at, at + n).join('\n') }), lines: n } : null;
			},
		},
	],
	write: { [HTML_COMMENT]: (node) => String(node.attrs.source) },
};
