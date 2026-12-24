// Enter, Shift+Enter and Mod+Enter, key by key.
// The Enter chain (presets/page.test.ts pins it): selected picture → start of a block → list rows →
// headings → quotes → code → split. `it.fails` rows are target behaviour: flip them to `it` once
// built, and drop the "today" row they replace.
import { describe, it } from 'vitest';
import { br, bullet, check, code, doc, h1, h2, img, numbered, p, quote, todo, type Case } from '../testing';

describe('Enter', () => {
	const cases: Case[] = [
		['on a selected picture: a paragraph under it', doc(p('a'), '<node>', img()), 'Enter', doc(p('a'), img(), p('<>'))],
		['on a selected picture above text: the paragraph goes between', doc('<node>', img(), p('b')), 'Enter', doc(img(), p('<>'), p('b'))],
		['in the middle of a paragraph: splits it', doc(p('ab<>cd')), 'Enter', doc(p('ab'), p('<>cd'))],
		['at the end of a paragraph: a new paragraph', doc(p('ab<>')), 'Enter', doc(p('ab'), p('<>'))],
		['in an empty paragraph: another paragraph', doc(p('<>')), 'Enter', doc(p(''), p('<>'))],
		['over a text selection: deletes it, then splits', doc(p('a<a>bc<b>d')), 'Enter', doc(p('a'), p('<>d'))],
		// Every editor moves the line down with the caret.
		['at the start of a block: a blank paragraph above, the caret stays with the text', doc(p('<>abc')), 'Enter', doc(p(''), p('<>abc'))],
		['at the start of a heading: a blank paragraph above, the caret stays', doc(h1('<>Title')), 'Enter', doc(p(''), h1('<>Title'))],
		// "Enter at the very start adds a row above".
		['at the start of a list row: an empty row of the same kind and depth above', doc(bullet('a'), todo(1, true, '<>abc')), 'Enter', doc(bullet('a'), todo(1, ''), todo(1, true, '<>abc'))],
	];
	it.each(cases)('%s', check);

	describe('in a list row', () => {
		const rows: Case[] = [
			['in the middle: two rows of the same kind and depth', doc(bullet('x'), bullet(1, 'ab<>cd')), 'Enter', doc(bullet('x'), bullet(1, 'ab'), bullet(1, '<>cd'))],
			['at the end of a numbered row: a numbered row', doc(numbered('x'), numbered(1, 'y'), numbered(2, 'a<>')), 'Enter', doc(numbered('x'), numbered(1, 'y'), numbered(2, 'a'), numbered(2, '<>'))],
			['in a checked to-do: the new row starts unchecked', doc(todo(true, 'ab<>cd')), 'Enter', doc(todo(true, 'ab'), todo('<>cd'))],
			['in an empty nested row: outdents one level, with its children', doc(bullet('a'), bullet(1, '<>'), bullet(2, 'c')), 'Enter', doc(bullet('a'), bullet('<>'), bullet(1, 'c'))],
			['in an empty nested row, twice: outdents, then becomes text', doc(bullet('a'), bullet(1, '<>')), ['Enter', 'Enter'], doc(bullet('a'), p('<>'))],
			['in an empty top row: becomes a paragraph; its children stay under it', doc(bullet('<>'), bullet(1, 'c'), bullet(2, 'd')), 'Enter', doc(p('<>'), bullet(1, 'c'), bullet(2, 'd'))],
			['in an empty checked to-do: becomes a paragraph', doc(todo(true, '<>')), 'Enter', doc(p('<>'))],
		];
		it.each(rows)('%s', check);
	});

	describe('in a heading', () => {
		const rows: Case[] = [
			['in the middle: the second half is a paragraph', doc(h2('Ti<>tle')), 'Enter', doc(h2('Ti'), p('<>tle'))],
			['at the end: a paragraph under it', doc(h1('Title<>')), 'Enter', doc(h1('Title'), p('<>'))],
		];
		it.each(rows)('%s', check);
	});

	describe('in a quote', () => {
		const rows: Case[] = [
			['in the middle of its only line: the rest leaves the quote', doc(quote(p('ab<>cd'))), 'Enter', doc(quote(p('ab')), p('<>cd'))],
			['at the end of its first line: the later lines leave with the caret', doc(quote(p('a<>'), p('b'))), 'Enter', doc(quote(p('a')), p('<>'), p('b'))],
			['in an empty last line: leaves the quote', doc(quote(p('a'), p('<>'))), 'Enter', doc(quote(p('a')), p('<>'))],
			['in an empty only line: the quote becomes a paragraph', doc(quote(p('<>'))), 'Enter', doc(p('<>'))],
			['at the start of its first line: a blank paragraph above the quote, the caret stays', doc(p('x'), quote(p('<>ab'))), 'Enter', doc(p('x'), p(''), quote(p('<>ab')))],
			['at the start of a later line: a blank line above it, in the quote', doc(quote(p('a'), p('<>b'))), 'Enter', doc(quote(p('a'), p(''), p('<>b')))],
			['in an empty middle line: leaves without leaving an empty line behind', doc(quote(p('a'), p('<>'), p('b'))), 'Enter', doc(quote(p('a')), p('<>'), p('b'))],
			['in an empty first line with lines after: the quote goes, the lines leave', doc(quote(p('<>'), p('b'))), 'Enter', doc(p('<>'), p('b'))],
			['in a heading: splits into a paragraph, in the quote', doc(quote(h1('a<>b'))), 'Enter', doc(quote(h1('a'), p('<>b')))],
			['in a list row: splits the row, in the quote', doc(quote(bullet('a<>b'))), 'Enter', doc(quote(bullet('a'), bullet('<>b')))],
			['in an empty list row: becomes a paragraph, in the quote', doc(quote(bullet('a'), bullet('<>'))), 'Enter', doc(quote(bullet('a'), p('<>')))],
			// Lists inside a quote work as they do outside.
			['in an empty nested list row: outdents', doc(quote(bullet('a'), bullet(1, '<>'))), 'Enter', doc(quote(bullet('a'), bullet('<>')))],
			['at the start of a list row: an empty row above, in the quote', doc(quote(numbered('<>a'))), 'Enter', doc(quote(numbered(''), numbered('<>a')))],
			['in code: a new line', doc(quote(code('a<>b'))), 'Enter', doc(quote(code('a\n<>b')))],
		];
		it.each(rows)('%s', check);
	});

	describe('in code', () => {
		const rows: Case[] = [
			['a new line, not a new block', doc(code('a<>b')), 'Enter', doc(code('a\n<>b'))],
			['at the start: a new line, not a block above', doc(code('<>ab')), 'Enter', doc(code('\n<>ab'))],
		];
		it.each(rows)('%s', check);
	});
});

describe('Shift+Enter', () => {
	const cases: Case[] = [
		['in a paragraph: a line break', doc(p('a<>b')), 'Shift-Enter', doc(p('a', br(), '<>b'))],
		['in a heading: a line break', doc(h1('a<>b')), 'Shift-Enter', doc(h1('a', br(), '<>b'))],
		['in a list row: a line break, same row', doc(bullet('x'), bullet(1, 'a<>b')), 'Shift-Enter', doc(bullet('x'), bullet(1, 'a', br(), '<>b'))],
		['in a quote: a line break', doc(quote(p('a<>b'))), 'Shift-Enter', doc(quote(p('a', br(), '<>b')))],
		// Leaves the code, taking the text after the caret along.
		['in code: leaves, carrying the text after the caret into the new paragraph', doc(code('ab<>cd')), 'Shift-Enter', doc(code('ab'), p('<>cd'))],
		['in code in a quote: leaves into a paragraph in the quote', doc(quote(code('ab<>'))), 'Shift-Enter', doc(quote(code('ab'), p('<>')))],
	];
	it.each(cases)('%s', check);
});

describe('Mod+Enter', () => {
	const cases: Case[] = [
		['in code: leaves into a paragraph under it', doc(code('ab<>')), 'Mod-Enter', doc(code('ab'), p('<>'))],
		['on a selected picture: a paragraph under it', doc('<node>', img(), p('b')), 'Mod-Enter', doc(img(), p('<>'), p('b'))],
		['in a paragraph: nothing happens (lists.test.ts checks the key is left alone)', doc(p('a<>b')), 'Mod-Enter', doc(p('a<>b'))],
	];
	it.each(cases)('%s', check);
	// Mod+Enter on a to-do is in lists.test.ts.
});
