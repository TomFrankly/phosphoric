// Mod+A as in Notion: the first press selects the caret's block's text, the second
// the whole page; a third selects every block.
import { describe, expect, it } from 'vitest';
import { hasBlockSelection, selectedBlocks } from '../index';
import { bullet, check, code, doc, editorWith, h2, img, p, press, quote, type Case } from '../testing';

describe('Mod+A', () => {
	const cases: Case[] = [
		['once: the block’s text', doc(p('a<>b'), p('c')), 'Mod-a', doc(p('<a>ab<b>'), p('c'))],
		['twice: the whole page', doc(p('a<>b'), p('c')), ['Mod-a', 'Mod-a'], doc(p('<all>ab'), p('c'))],
		['once from part of the block: the whole block', doc(h2('T<a>it<b>le')), 'Mod-a', doc(h2('<a>Title<b>'))],
		['in an empty block: the whole page at once', doc(p('a'), p('<>')), 'Mod-a', doc(p('<all>a'), p(''))],
		['from a selection across blocks: the whole page', doc(p('a<a>b'), p('c<b>')), 'Mod-a', doc(p('<all>ab'), p('c'))],
		['on a selected picture: the whole page', doc('<node>', img(), p('b')), 'Mod-a', doc('<all>', img(), p('b'))],
		['in a list row: the row’s text', doc(bullet('a'), bullet(1, 'b<>c')), 'Mod-a', doc(bullet('a'), bullet(1, '<a>bc<b>'))],
		['in a quote: the line’s text', doc(quote(p('a<>b'), p('c'))), 'Mod-a', doc(quote(p('<a>ab<b>'), p('c')))],
		['in code: the code', doc(code('a\nb<>')), 'Mod-a', doc(code('<a>a\nb<b>'))],
	];
	it.each(cases)('%s', check);

	it('a third time selects every block (block selection)', () => {
		const view = editorWith(doc(p('a<>b'), p('c')));
		press(view, 'Mod-a', 3);
		expect(hasBlockSelection(view.state)).toBe(true);
		expect(selectedBlocks(view.state)).toEqual([0, 4]);
	});
});
