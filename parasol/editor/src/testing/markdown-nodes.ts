/**
 * Test-only extensions for the Markdown tests (footnotes are the editor's own; tables,
 * toggles and callouts the page preset's), and a docs host's
 * directives (`{{name}}` variables, `::answer[id]`, `::block[id]`, `::screenshot[what]`), written the
 * way a docs app writes its own: an extension with a node and its `markdown`. `docsSchema` is the
 * page preset with all of them, which is what a docs editor reads and writes.
 *
 * Node specs cut to what Markdown needs: no DOM rules beyond a tag.
 */
import type { NodeSpec } from 'prosemirror-model';
import type { Extension } from '../core/extension';
import type { MarkdownRules } from '../core/markdown';
import { buildSchema } from '../core/schema';
import { footnotes } from '../extensions/footnote';
import { pageExtensions } from '../presets/page';

/** Footnotes are the editor's own now (extensions/footnote); the name stays for the tests. */
export const footnoteTest: Extension = footnotes;

// ── A docs host's directives ────────────────────────────────────────────────────────────────

/** `{{name}}`: a variable, an inline chip that takes the marks around it (not in code). */
export const variableTest: Extension = {
	name: 'variable',
	nodes: { variable: { inline: true, group: 'inline', atom: true, attrs: { name: { default: '' } }, toDOM: () => ['span', 0] } },
	markdown: {
		inline: [
			{
				name: 'variable',
				start: '{',
				parse(text, at, md) {
					const m = /^\{\{\s*([\w.-]+)\s*\}\}/.exec(text.slice(at));
					return m ? { nodes: [md.schema.nodes.variable.create({ name: m[1] }, null, md.marks)], length: m[0].length } : null;
				},
			},
		],
		write: { variable: (node) => `{{${node.attrs.name}}}` },
	},
};

/** A one-line directive, `::name[id]`, as a block that holds no text. */
const directive = (name: string, node: string): MarkdownRules => {
	const line = new RegExp(`^::${name}\\[([\\w-]+)\\]\\s*$`);
	return {
		blocks: [{ name, priority: 90, starts: (lines, at) => line.test(lines[at]), parse: (lines, at, md) => ({ node: md.schema.nodes[node].create({ id: line.exec(lines[at])![1] }), lines: 1 }) }],
		write: { [node]: (n) => `::${name}[${n.attrs.id}]` },
	};
};
const idBlock: NodeSpec = { group: 'block', atom: true, attrs: { id: { default: '' } }, toDOM: () => ['div'] };

export const answerTest: Extension = { name: 'answer', nodes: { answer: idBlock }, markdown: directive('answer', 'answer') };
export const reusableTest: Extension = { name: 'reusable', nodes: { reusable: idBlock }, markdown: directive('block', 'reusable') };

/** `::screenshot[what to take]`: a block whose text says what the picture should show. */
const SHOT_LINE = /^::screenshot\[((?:\\.|[^\\\]])*)\][ \t]*$/;
export const screenshotTest: Extension = {
	name: 'screenshot',
	nodes: { screenshot: { content: 'text*', marks: '', group: 'block', toDOM: () => ['div', 0] } },
	markdown: {
		blocks: [
			{
				name: 'screenshot',
				priority: 90,
				starts: (lines, at) => SHOT_LINE.test(lines[at]),
				parse(lines, at, md) {
					const shot = SHOT_LINE.exec(lines[at])![1].replace(/\\(.)/g, '$1');
					return { node: md.schema.nodes.screenshot.create(null, shot ? md.schema.text(shot) : null), lines: 1 };
				},
			},
		],
		write: { screenshot: (node) => `::screenshot[${node.textContent.replace(/\s+/g, ' ').trim().replace(/([\\\]])/g, '\\$1')}]` },
	},
};

export const docsExtensions: Extension[] = [...pageExtensions, footnoteTest, variableTest, answerTest, reusableTest, screenshotTest];

/** The page schema with tables, toggles, callouts, footnotes and the docs directives. */
export const docsSchema = buildSchema(docsExtensions);
