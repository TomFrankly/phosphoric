/**
 * The divider in Markdown: `---` (and `***`, `___`, `- - -` read the same).
 */
import type { MarkdownRules } from '../../core/markdown';

const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;

export const dividerMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'divider',
			// 80: before a list's (10), so `- - -` and `***` are rules.
			priority: 80,
			starts: (lines, at) => RULE.test(lines[at]),
			parse: (_lines, _at, md) => ({ node: md.schema.nodes.horizontal_rule.create(), lines: 1 }),
		},
	],
	write: { horizontal_rule: () => '---' },
};
