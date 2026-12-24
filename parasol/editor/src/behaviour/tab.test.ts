// Tab and Shift+Tab, key by key. In a list row (in the document or a
// quote) they indent and outdent the row with its children, one level deeper than the row above at
// most; over several rows, all of them or none. They are always taken in a list or a quote (so
// focus doesn't leave mid-list). Anywhere else they aren't taken, so focus moves on. `it.fails`
// rows are targets: flip them to `it` once built.
import { describe, expect, it } from 'vitest';
import { bullet, check, doc, editorWith, h1, numbered, p, press, quote, todo, type Case } from '../testing';

describe('Tab', () => {
	const cases: Case[] = [
		['indents a row under the row above', doc(bullet('a'), bullet('<>b')), 'Tab', doc(bullet('a'), bullet(1, '<>b'))],
		['indents numbered rows and to-dos the same way', doc(numbered('a'), todo(true, '<>b')), 'Tab', doc(numbered('a'), todo(1, true, '<>b'))],
		['takes the row’s children along, keeping their shape', doc(bullet('a'), bullet('<>b'), bullet(1, 'c'), bullet(2, 'd'), bullet('e')), 'Tab', doc(bullet('a'), bullet(1, '<>b'), bullet(2, 'c'), bullet(3, 'd'), bullet('e'))],
		['goes at most one level deeper than the row above', doc(bullet('a'), bullet(1, 'b'), bullet(1, '<>c')), ['Tab', 'Tab'], doc(bullet('a'), bullet(1, 'b'), bullet(2, '<>c'))],
		['the first row can’t indent', doc(bullet('<>a'), bullet('b')), 'Tab', doc(bullet('<>a'), bullet('b'))],
		['a row under a paragraph nests under it', doc(p('x'), bullet('<>a')), 'Tab', doc(p('x'), bullet(1, '<>a'))],
		['works with the caret anywhere in the row', doc(bullet('a'), bullet('b<>c')), 'Tab', doc(bullet('a'), bullet(1, 'b<>c'))],
		// A selection across rows indents all of them, or none if one can't go.
		['over several rows: indents all of them', doc(bullet('a'), bullet('<a>b'), bullet('c<b>')), 'Tab', doc(bullet('a'), bullet(1, '<a>b'), bullet(1, 'c<b>'))],
		['over several rows with children: each row’s children go along once', doc(bullet('a'), bullet('<a>b'), bullet(1, 'b1'), bullet('c<b>')), 'Tab', doc(bullet('a'), bullet(1, '<a>b'), bullet(2, 'b1'), bullet(1, 'c<b>'))],
		['over several rows where one can’t go: none move', doc(bullet('<a>a'), bullet('b<b>')), 'Tab', doc(bullet('<a>a'), bullet('b<b>'))],
		['over rows and a paragraph: all of them move', doc(bullet('a'), bullet('<a>b'), p('x'), bullet('c<b>')), 'Tab', doc(bullet('a'), bullet(1, '<a>b'), p(1, 'x'), bullet(1, 'c<b>'))],
		// Lists inside a quote indent.
		['in a quote’s list row: indents, with its children', doc(quote(bullet('a'), bullet('<>b'), bullet(1, 'c'))), 'Tab', doc(quote(bullet('a'), bullet(1, '<>b'), bullet(2, 'c')))],
		['over several rows in a quote: indents all of them', doc(quote(bullet('a'), bullet('<a>b'), bullet('c<b>'))), 'Tab', doc(quote(bullet('a'), bullet(1, '<a>b'), bullet(1, 'c<b>')))],
	];
	it.each(cases)('%s', check);

	it('is taken in a list row even when it can’t indent', () => {
		expect(press(editorWith(doc(bullet('<>a'))), 'Tab')).toBe(true);
		expect(press(editorWith(doc(quote(bullet('<>a')))), 'Tab')).toBe(true);
	});
	it('is not taken in a paragraph or heading, so focus moves on', () => {
		expect(press(editorWith(doc(p('<>a'))), 'Tab')).toBe(false);
		expect(press(editorWith(doc(h1('<>a'))), 'Tab')).toBe(false);
	});
	it('is taken in a quote line, so focus doesn’t leave the quote', () => {
		expect(press(editorWith(doc(quote(p('<>a')))), 'Tab')).toBe(true);
		expect(press(editorWith(doc(quote(p('<>a')))), 'Shift-Tab')).toBe(true);
	});

	// Tab on a paragraph, a heading, a quote or a page block nests it too: nest.test.ts.
});

describe('Shift+Tab', () => {
	const cases: Case[] = [
		['outdents a row, with its children', doc(bullet('a'), bullet(1, '<>b'), bullet(2, 'c'), bullet(1, 'd')), 'Shift-Tab', doc(bullet('a'), bullet('<>b'), bullet(1, 'c'), bullet(1, 'd'))],
		['a top-level row stays', doc(bullet('<>a')), 'Shift-Tab', doc(bullet('<>a'))],
		['over several rows: outdents all of them', doc(bullet('a'), bullet(1, '<a>b'), bullet(1, 'c<b>')), 'Shift-Tab', doc(bullet('a'), bullet('<a>b'), bullet('c<b>'))],
		['over several rows where one is at the top: none move', doc(bullet('<a>a'), bullet(1, 'b<b>')), 'Shift-Tab', doc(bullet('<a>a'), bullet(1, 'b<b>'))],
		['in a quote’s list row: outdents', doc(quote(bullet('a'), bullet(1, '<>b'))), 'Shift-Tab', doc(quote(bullet('a'), bullet('<>b')))],
	];
	it.each(cases)('%s', check);

	it('is taken in a list row, not in a paragraph', () => {
		expect(press(editorWith(doc(bullet('<>a'))), 'Shift-Tab')).toBe(true);
		expect(press(editorWith(doc(p('<>a'))), 'Shift-Tab')).toBe(false);
	});
});
