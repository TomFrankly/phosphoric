// Backspace and Delete, key by key. The Backspace chain
// (presets/page.test.ts pins it): the block after a quote → top-level list row → nested list row →
// empty heading → code → a quote's first line → the base keymap (delete the selection, join
// backward, select the node before). Quote cases are in quote.test.ts. `it.fails` rows are
// targets: flip them to `it` once built.
import { describe, expect, it } from 'vitest';
import { bullet, check, code, doc, expectAfter, h1, img, numbered, p, quote, todo, type Case } from '../testing';

describe('Backspace', () => {
	describe('at the start of a list row', () => {
		const rows: Case[] = [
			['a top-level row becomes a paragraph, keeping its text', doc(bullet('<>abc')), 'Backspace', doc(p('<>abc'))],
			['a numbered row too', doc(p('x'), numbered('<>abc')), 'Backspace', doc(p('x'), p('<>abc'))],
			['a checked to-do too', doc(todo(true, '<>abc')), 'Backspace', doc(p('<>abc'))],
			['an empty top-level row becomes an empty paragraph', doc(bullet('a'), bullet('<>')), 'Backspace', doc(bullet('a'), p('<>'))],
			['a top-level row becomes text; its children stay under it', doc(bullet('<>a'), bullet(1, 'b'), bullet(2, 'c'), bullet('d')), 'Backspace', doc(p('<>a'), bullet(1, 'b'), bullet(2, 'c'), bullet('d'))],
			// Today a nested row joins onto the block above (Notion's text-at-the-same-indent is a todo below).
			['a nested row becomes text at the same indent; its children stay', doc(bullet('a'), bullet(1, '<>b'), bullet(2, 'c')), 'Backspace', doc(bullet('a'), p(1, '<>b'), bullet(2, 'c'))],
			['a nested row under a paragraph becomes text there; its children stay', doc(p('a'), bullet(1, '<>b'), bullet(2, 'c')), 'Backspace', doc(p('a'), p(1, '<>b'), bullet(2, 'c'))],
			// "an empty nested row is deleted outright and the caret goes up". Already so.
			['an empty nested row goes, and the caret goes up', doc(bullet('a'), bullet(1, '<>')), 'Backspace', doc(bullet('a<>'))],
			// Lists inside quotes.
			['in a quote, a top-level row becomes a paragraph there', doc(quote(bullet('<>a'))), 'Backspace', doc(quote(p('<>a')))],
			['in a quote, a top-level row becomes text; its children stay', doc(quote(bullet('<>a'), bullet(1, 'b'))), 'Backspace', doc(quote(p('<>a'), bullet(1, 'b')))],
			['in a quote, a nested row becomes text at the same indent', doc(quote(bullet('a'), bullet(1, '<>b'), bullet(2, 'c'))), 'Backspace', doc(quote(bullet('a'), p(1, '<>b'), bullet(2, 'c')))],
		];
		it.each(rows)('%s', check);
	});

	describe('in headings and code', () => {
		const rows: Case[] = [
			['an empty heading becomes a paragraph', doc(p('x'), h1('<>')), 'Backspace', doc(p('x'), p('<>'))],
			['an empty code block becomes a paragraph', doc(p('x'), code('<>')), 'Backspace', doc(p('x'), p('<>'))],
			['at the start of a heading with text: joins onto the paragraph above', doc(p('x'), h1('<>ab')), 'Backspace', doc(p('x<>ab'))],
			['at the start of the first block, a heading with text: nothing', doc(h1('<>ab')), 'Backspace', doc(h1('<>ab'))],
			['at the start of code with text: it becomes a paragraph (Notion)', doc(p('x'), code('<>ab')), 'Backspace', doc(p('x'), p('<>ab'))],
			['an empty heading in a quote becomes a paragraph there', doc(quote(h1('<>'))), 'Backspace', doc(quote(p('<>')))],
		];
		it.each(rows)('%s', check);
	});

	describe('between blocks', () => {
		const rows: Case[] = [
			['at the start of a paragraph after a list row: joins onto the row', doc(bullet('x'), bullet(1, 'a'), p('<>b')), 'Backspace', doc(bullet('x'), bullet(1, 'a<>b'))],
			['at the start of a paragraph after a paragraph: joins', doc(p('a'), p('<>b')), 'Backspace', doc(p('a<>b'))],
			['at the start of a paragraph after a picture: the picture goes', doc(img(), p('<>b')), 'Backspace', doc(p('<>b'))],
			['in an empty paragraph after a paragraph: it goes', doc(p('a'), p('<>')), 'Backspace', doc(p('a<>'))],
			['over a selection across blocks: deletes it and joins', doc(p('a<a>b'), p('c<b>d')), 'Backspace', doc(p('a<>d'))],
		];
		it.each(rows)('%s', check);
	});

	describe('on a selected picture', () => {
		const rows: Case[] = [
			['removes it', doc(p('a'), '<node>', img()), 'Backspace', doc(p('a<>'))],
			// "leaves a paragraph if the page would be empty". Already so.
			['the only block: leaves an empty paragraph', doc('<node>', img()), 'Backspace', doc(p('<>'))],
			['the only block, with Delete: leaves an empty paragraph', doc('<node>', img()), 'Delete', doc(p('<>'))],
		];
		it.each(rows)('%s', check);
	});

	describe('target', () => {
		// Notion turns a nested row into text at the same indent; its rows
		// are under "at the start of a list row" above and in nest.test.ts.
		// The title's rows are in page-title.test.ts.
		it('in an empty first block: the caret goes to the page title', () => {
			const went: unknown[] = [];
			expectAfter(doc(p('<>'), p('a')), 'Backspace', doc(p('<>a')), { editor: { title: { has: () => true, focus: () => void went.push(1) } } });
			expect(went).toHaveLength(1);
		});
		it.todo('right after an input rule: undoes the rule (in input-rules.test.ts)');
	});
});
