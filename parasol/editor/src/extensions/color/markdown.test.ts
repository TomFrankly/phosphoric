/** Text color and highlight written to Markdown and read back (./markdown.ts). */
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { fromMarkdown as read, writeMarkdown } from '../../markdown';
import { docsSchema as schema } from '../../testing/markdown-nodes';

const fromMarkdown = (md: string) => read(md, schema);
const colorsOf = (d: PMNode) => {
	const out: [string, string][] = [];
	d.descendants((n) => {
		if (n.isText) for (const m of n.marks) if (m.type.name === 'textColor' || m.type.name === 'highlight') out.push([m.type.name, `${m.attrs.color}:${n.text}`]);
	});
	return out;
};
function roundTrip(md: string) {
	const d = fromMarkdown(md);
	expect(writeMarkdown(d)).toBe(md);
	return d;
}

describe('color in Markdown', () => {
	it('writes the yellow highlight as ==text==', () => {
		expect(colorsOf(roundTrip('A ==bright== word.\n'))).toEqual([['highlight', 'yellow:bright']]);
	});
	it('writes other highlights and text colors as inline HTML', () => {
		const d = roundTrip('<mark style="background-color: blue">sky</mark> and <span style="color: red">fire</span>.\n');
		expect(colorsOf(d)).toEqual([
			['highlight', 'blue:sky'],
			['textColor', 'red:fire'],
		]);
	});
	it('keeps bold inside a color, and a color round a highlight', () => {
		const d = roundTrip('<span style="color: green">a **b** ==c==</span>\n');
		expect(colorsOf(d)).toEqual([
			['textColor', 'green:a '],
			['textColor', 'green:b'],
			['textColor', 'green: '],
			['textColor', 'green:c'],
			['highlight', 'yellow:c'],
		]);
	});
	it('reads the page’s own attributes, a bare <mark> and grey', () => {
		expect(colorsOf(fromMarkdown('<span data-text-color="purple">x</span> <mark>y</mark> <span style="color:grey">z</span>\n'))).toEqual([
			['textColor', 'purple:x'],
			['highlight', 'yellow:y'],
			['textColor', 'gray:z'],
		]);
	});
	it('leaves a color it doesn’t know as text', () => {
		const d = fromMarkdown('<span style="color: #123456">x</span>\n');
		expect(colorsOf(d)).toEqual([]);
	});
	it('leaves == in plain text as typed, escaping only one that would open a highlight', () => {
		for (const [text, md] of [
			['a == b == c', 'a == b == c\n'],
			['x === y', 'x === y\n'],
			['==not a highlight==', '\\==not a highlight==\n'],
		]) {
			const d = schema.nodes.doc.create(null, [schema.nodes.paragraph.create(null, [schema.text(text)])]);
			expect(writeMarkdown(d)).toBe(md);
			expect(fromMarkdown(md).textContent).toBe(text);
			expect(colorsOf(fromMarkdown(md))).toEqual([]);
		}
	});
});
