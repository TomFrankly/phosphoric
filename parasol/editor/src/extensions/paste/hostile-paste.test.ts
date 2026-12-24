/** Pasted text and Markdown made to freeze or crash the page: each must read, and quickly. */
import { DOMParser as PMDOMParser } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { fromMarkdown } from '../../markdown/read';
import { looksLikeMarkdown } from '../../markdown/parse';
import { schema } from '../../presets/page';
import * as detect from './detect';
import { textToBlocks } from './text-blocks';

/** Far over what a linear read takes here, far under the seconds the same text took when it wasn't. */
const QUICK = 1000;
const ms = (run: () => unknown) => {
	const from = performance.now();
	run();
	return performance.now() - from;
};

describe('a long run of blank lines', () => {
	const text = `a${'\n'.repeat(4000)}b`;
	it.each(Object.entries({ looksLikeMarkdown, ...detect }).filter(([, f]) => typeof f === 'function' && f.length === 1) as [string, (t: string) => unknown][])('%s reads it at once', (_, read) => {
		expect(ms(() => read(text))).toBeLessThan(QUICK);
	});
});

describe('nesting without end', () => {
	it.each([
		['quotes', '>'.repeat(5000) + ' x'],
		['spaced quotes', '> '.repeat(5000) + 'x'],
		['list markers', '- '.repeat(3000) + 'x'],
		['toggles', '<details>\n'.repeat(1500) + 'x'],
		['link text', '['.repeat(4000) + 'x' + '](https://x.invalid)'.repeat(4000)],
		['highlights', '<mark>'.repeat(4000) + 'x' + '</mark>'.repeat(4000)],
	])('%s: the text is still there', (_, text) => {
		expect(fromMarkdown(text, schema).textContent).toContain('x');
		expect(textToBlocks(text, schema)!.map((n) => n.textContent).join('')).toContain('x');
	});

	it('reads ordinary nesting as before', () => {
		let node = fromMarkdown('> '.repeat(20) + 'x', schema).firstChild!;
		for (let i = 1; i < 20; i++) node = node.firstChild!;
		expect(node.type.name).toBe('blockquote');
		expect(node.textContent).toBe('x');
	});
});

it('a pasted cell spans no more columns than HTML allows', () => {
	const dom = new DOMParser().parseFromString('<table><tr><td colspan="10000000" rowspan="10000000">a</td></tr></table>', 'text/html');
	let cell: Record<string, unknown> = {};
	PMDOMParser.fromSchema(schema).parse(dom.body).descendants((n) => void (n.type.name === 'table_cell' && (cell = n.attrs)));
	expect([cell.colspan, cell.rowspan]).toEqual([1000, 1000]);
});
