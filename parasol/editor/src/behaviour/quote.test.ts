// Quotes as containers: making one, leaving one, Backspace in and around one.
// Enter in a quote is in enter.test.ts, lists in a quote in lists.test.ts, Tab in
// tab.test.ts.
import { describe, it } from 'vitest';
import { bullet, check, doc, h1, p, quote, type Case } from '../testing';

describe('making a quote', () => {
	const cases: Case[] = [
		['" and a space', doc(p('<>ab')), { type: '" ' }, doc(quote(p('<>ab')))],
		['" on a list row keeps its children under the quote', doc(bullet('<>a'), bullet(1, 'b')), { type: '" ' }, doc(quote(bullet('<>a')), bullet(1, 'b'))],
		['Mod+Shift+> wraps the block', doc(p('a'), h1('b<>')), 'Mod-Shift->', doc(p('a'), quote(h1('b<>')))],
		['Mod+Shift+> over several blocks wraps them in one quote', doc(p('<a>a'), p('b<b>')), 'Mod-Shift->', doc(quote(p('<a>a'), p('b<b>')))],
		['two quotes side by side stay two', doc(quote(p('a')), p('<>b')), { type: '" ' }, doc(quote(p('a')), quote(p('<>b')))],
	];
	it.each(cases)('%s', check);
});

describe('Backspace in and around a quote', () => {
	const cases: Case[] = [
		['in an empty only line: the quote unwraps to a paragraph', doc(p('x'), quote(p('<>'))), 'Backspace', doc(p('x'), p('<>'))],
		['in an empty first line: the line goes, the caret to the next', doc(p('x'), quote(p('<>'), p('b'))), 'Backspace', doc(p('x'), quote(p('<>b')))],
		// Decided: Notion turns a quote into text, so the line leaves the quote rather than joining the block above.
		['at the start of the first line: the line leaves the quote as text', doc(p('x'), quote(p('<>ab'))), 'Backspace', doc(p('x'), p('<>ab'))],
		['at the start of the first of several lines: that line leaves, the rest stay quoted', doc(quote(p('<>a'), p('b'))), 'Backspace', doc(p('<>a'), quote(p('b')))],
		['at the start of the page’s first block, a quote: the line leaves it', doc(quote(p('<>ab'))), 'Backspace', doc(p('<>ab'))],
		['at the start of a list row as its first line: the row becomes text first', doc(quote(bullet('<>a'))), ['Backspace', 'Backspace'], doc(p('<>a'))],
		['at the start of the block after a quote: merges into its last line', doc(quote(p('a')), p('<>b')), 'Backspace', doc(quote(p('a<>b')))],
		['at the start of a list row after a quote: its text merges into the last line', doc(quote(p('a')), bullet('<>b')), 'Backspace', doc(quote(p('a<>b')))],
		['in an empty paragraph after a quote: it goes, the caret to the quote’s end', doc(quote(p('a')), p('<>')), 'Backspace', doc(quote(p('a<>')))],
		['after a quote ending in a quote: merges into the inner quote’s last line', doc(quote(p('a'), quote(p('b'))), p('<>c')), 'Backspace', doc(quote(p('a'), quote(p('b<>c'))))],
		['at the start of a later line: joins onto the line above', doc(quote(p('a'), p('<>b'))), 'Backspace', doc(quote(p('a<>b')))],
		['in an empty later line: it goes', doc(quote(p('a'), p('<>'))), 'Backspace', doc(quote(p('a<>')))],
	];
	it.each(cases)('%s', check);
});
