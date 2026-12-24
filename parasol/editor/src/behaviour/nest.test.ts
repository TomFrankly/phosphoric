// Any block nests, key by key: a `depth` on every block, the same flat model as list
// rows, so Tab puts a paragraph, a heading, a quote, a picture or a page block under the block
// above, its children (the deeper blocks right after it) moving with it, as in Notion. Enter and
// Backspace on nested lines are Notion's: an empty nested line and the start of a nested
// line go out a level; a list row's start becomes text at the same indent.
import { describe, expect, it } from 'vitest';
import { NodeSelection } from 'prosemirror-state';
import { normalizeDoc } from '../model/normalize';
import { at, bullet, check, doc, editorWith, expectDoc, h1, hr, img, p, page, press, quote, todo, type Case } from '../testing';

describe('Tab on any block', () => {
	const cases: Case[] = [
		['nests a paragraph under the paragraph above', doc(p('a'), p('<>b')), 'Tab', doc(p('a'), p(1, '<>b'))],
		['nests a heading', doc(p('a'), h1('<>b')), 'Tab', doc(p('a'), h1(1, '<>b'))],
		['nests a paragraph under a list row, lined up with its text', doc(bullet('a'), p('<>b')), 'Tab', doc(bullet('a'), p(1, '<>b'))],
		['nests a list row under a paragraph (Notion)', doc(p('x'), bullet('<>a')), 'Tab', doc(p('x'), bullet(1, '<>a'))],
		['takes its children along, whatever they are', doc(p('a'), p('<>b'), bullet(1, 'c'), p(2, 'd'), p('e')), 'Tab', doc(p('a'), p(1, '<>b'), bullet(2, 'c'), p(3, 'd'), p('e'))],
		['goes at most one level deeper than the block above', doc(p('a'), p(1, 'b'), p(1, '<>c')), ['Tab', 'Tab'], doc(p('a'), p(1, 'b'), p(2, '<>c'))],
		['the first block can’t nest', doc(p('<>a'), p('b')), 'Tab', doc(p('<>a'), p('b'))],
		['over several blocks: nests all of them', doc(p('a'), p('<a>b'), h1('c<b>')), 'Tab', doc(p('a'), p(1, '<a>b'), h1(1, 'c<b>'))],
		['over rows and a paragraph: all of them move', doc(bullet('a'), bullet('<a>b'), p('x'), bullet('c<b>')), 'Tab', doc(bullet('a'), bullet(1, '<a>b'), p(1, 'x'), bullet(1, 'c<b>'))],
		['in a quote: nests a line under the line above', doc(quote(p('a'), p('<>b'))), 'Tab', doc(quote(p('a'), p(1, '<>b')))],
		['nests a whole quote under the block above, its lines staying as they are', doc(p('a'), quote(p('<>b'))), 'Tab', doc(p('a'), quote(1, p('<>b')))],
	];
	it.each(cases)('%s', check);

	// A plain heading takes no children, as in Notion (only a toggle heading does): Tab under it
	// changes nothing, as a drag under it doesn't nest (drag.test.ts).
	const underHeading: Case[] = [
		['under a plain heading: stays level with it', doc(h1('a'), p('<>b')), 'Tab', doc(h1('a'), p('<>b'))],
		['a list row under a heading stays too', doc(h1('a'), bullet('<>b')), 'Tab', doc(h1('a'), bullet('<>b'))],
		['a nested heading: the block after it goes no deeper', doc(p('a'), h1(1, 'b'), p('<>c')), 'Tab', doc(p('a'), h1(1, 'b'), p(1, '<>c'))],
		['over several blocks, the first under a heading: none move', doc(h1('a'), p('<a>b'), p('c<b>')), 'Tab', doc(h1('a'), p('<a>b'), p('c<b>'))],
		// Blocks already under a heading (a page from before, Backspace in a toggle heading) stay there and work as ever.
		['a block already under a heading nests under its sibling', doc(h1('a'), p(1, 'b'), p(1, '<>c')), 'Tab', doc(h1('a'), p(1, 'b'), p(2, '<>c'))],
		['the block after one already under a heading nests beside it', doc(h1('a'), p(1, 'b'), p('<>c')), 'Tab', doc(h1('a'), p(1, 'b'), p(1, '<>c'))],
		['one already under a heading comes out with Shift+Tab', doc(h1('a'), p(1, '<>b')), 'Shift-Tab', doc(h1('a'), p('<>b'))],
		['Tab on one already under a heading leaves it there', doc(h1('a'), p(1, '<>b')), 'Tab', doc(h1('a'), p(1, '<>b'))],
	];
	it.each(underHeading)('%s', check);

	it('nests a selected page block (a sub-page under a bullet)', () => {
		const view = editorWith(doc(bullet('a'), '<node>', page('p1', 'Child')));
		press(view, 'Tab');
		expectDoc(view, doc(bullet('a'), '<node>', at(1, page('p1', 'Child'))));
	});
	it('nests a selected picture', () => {
		const view = editorWith(doc(p('a'), '<node>', img()));
		press(view, 'Tab');
		expect(view.state.doc.child(1).attrs.depth).toBe(1);
		expect(view.state.selection).toBeInstanceOf(NodeSelection);
	});
	it('is taken in a nested block even when it can’t go deeper, so focus stays in the outline', () => {
		expect(press(editorWith(doc(p('a'), p(1, '<>b'))), 'Tab')).toBe(true);
	});
	it('is not taken on the first line, so focus moves on', () => {
		expect(press(editorWith(doc(p('<>a'))), 'Tab')).toBe(false);
	});
});

describe('Shift+Tab on any block', () => {
	const cases: Case[] = [
		['takes a nested paragraph out a level, with its children', doc(p('a'), p(1, '<>b'), p(2, 'c'), p(1, 'd')), 'Shift-Tab', doc(p('a'), p('<>b'), p(1, 'c'), p(1, 'd'))],
		['a heading too', doc(p('a'), h1(1, '<>b')), 'Shift-Tab', doc(p('a'), h1('<>b'))],
		['over several blocks: all of them', doc(p('a'), p(1, '<a>b'), bullet(1, 'c<b>')), 'Shift-Tab', doc(p('a'), p('<a>b'), bullet('c<b>'))],
	];
	it.each(cases)('%s', check);

	it('is not taken at the top level', () => {
		expect(press(editorWith(doc(p('a'), p('<>b'))), 'Shift-Tab')).toBe(false);
	});
});

describe('Enter in a nested block', () => {
	const cases: Case[] = [
		['at the end: a new line at the same depth', doc(p('a'), p(1, 'b<>')), 'Enter', doc(p('a'), p(1, 'b'), p(1, '<>'))],
		['in the middle: both halves keep the depth', doc(p('a'), p(1, 'b<>c')), 'Enter', doc(p('a'), p(1, 'b'), p(1, '<>c'))],
		['at the start: an empty line above at the same depth', doc(p('a'), p(1, '<>b')), 'Enter', doc(p('a'), p(1, ''), p(1, '<>b'))],
		['on an empty nested line: it goes out a level (Notion)', doc(p('a'), p(1, 'b'), p(2, '<>')), 'Enter', doc(p('a'), p(1, 'b'), p(1, '<>'))],
		['at the end of a nested heading: a paragraph at the same depth', doc(p('a'), h1(1, 'b<>')), 'Enter', doc(p('a'), h1(1, 'b'), p(1, '<>'))],
		['at the end of a list row’s nested paragraph: a paragraph, not a row', doc(bullet('a'), p(1, 'b<>')), 'Enter', doc(bullet('a'), p(1, 'b'), p(1, '<>'))],
	];
	it.each(cases)('%s', check);
});

describe('Backspace in a nested block', () => {
	const cases: Case[] = [
		['at the start of a nested paragraph: it goes out a level, with its children', doc(p('a'), p(1, '<>b'), p(2, 'c')), 'Backspace', doc(p('a'), p('<>b'), p(1, 'c'))],
		['at the start of a nested heading: out a level', doc(p('a'), h1(1, '<>b')), 'Backspace', doc(p('a'), h1('<>b'))],
		['at the start of a nested list row: text at the same indent, children stay under it (Notion)', doc(bullet('a'), bullet(1, '<>b'), bullet(2, 'c')), 'Backspace', doc(bullet('a'), p(1, '<>b'), bullet(2, 'c'))],
		['then again: out a level', doc(bullet('a'), bullet(1, '<>b')), ['Backspace', 'Backspace'], doc(bullet('a'), p('<>b'))],
		['at the start of a to-do under a paragraph: text at the same indent', doc(p('a'), todo(1, true, '<>b')), 'Backspace', doc(p('a'), p(1, '<>b'))],
		['in a quote: a nested row becomes text there', doc(quote(bullet('a'), bullet(1, '<>b'))), 'Backspace', doc(quote(bullet('a'), p(1, '<>b')))],
		['an empty nested row goes, and the caret goes up', doc(bullet('a'), bullet(1, '<>')), 'Backspace', doc(bullet('a<>'))],
		['an empty nested row’s children move up into its place', doc(bullet('a'), bullet(1, '<>'), bullet(2, 'c')), 'Backspace', doc(bullet('a<>'), bullet(1, 'c'))],
		['at the start of a block nested under a quote: out a level, not into the quote', doc(quote(p('q')), p(1, '<>b')), 'Backspace', doc(quote(p('q')), p('<>b'))],
		['at the top level a paragraph still joins the one above', doc(p('a'), p('<>b')), 'Backspace', doc(p('a<>b'))],
	];
	it.each(cases)('%s', check);
});

describe('Turn into keeps depth', () => {
	const cases: Case[] = [
		['⌘⌥1 on a nested paragraph: a heading at the same depth', doc(p('a'), p(1, '<>b'), p(2, 'c')), 'Mod-Alt-1', doc(p('a'), h1(1, '<>b'), p(2, 'c'))],
		['⌘⌥0 on a nested row: text at the same depth, its children stay', doc(bullet('a'), bullet(1, '<>b'), bullet(2, 'c')), 'Mod-Alt-0', doc(bullet('a'), p(1, '<>b'), bullet(2, 'c'))],
		['⌘⌥5 on a nested paragraph: a row at the same depth', doc(p('a'), p(1, '<>b')), 'Mod-Alt-5', doc(p('a'), bullet(1, '<>b'))],
		['# on a nested paragraph: a heading at the same depth', doc(p('a'), p(1, '<>')), { type: '# ' }, doc(p('a'), h1(1, '<>'))],
		['- on a nested paragraph: a row at the same depth', doc(p('a'), p(1, 'b'), p(2, '<>')), { type: '- ' }, doc(p('a'), p(1, 'b'), bullet(2, '<>'))],
		['[] on a nested paragraph: a to-do at the same depth', doc(p('a'), p(1, '<>')), { type: '[] ' }, doc(p('a'), todo(1, '<>'))],
		['--- on a nested paragraph: the divider and the line after it at the same depth', doc(p('a'), p(1, '<>')), { type: '---' }, doc(p('a'), at(1, hr()), p(1, '<>'))],
		['" on a nested paragraph: the quote takes the depth, its children stay', doc(p('a'), p(1, '<>b'), p(2, 'c')), { type: '" ' }, doc(p('a'), quote(1, p('<>b')), p(2, 'c'))],
	];
	it.each(cases)('%s', check);
});

describe('the depth is kept right', () => {
	it('a block can’t sit more than one under the block above, and the first block is at the top', () => {
		const fixed = normalizeDoc(doc(p(2, 'a'), p(3, 'b'), quote(1, p(2, 'c')), at(2, img())).node);
		expect(fixed.content.content.map((n) => n.attrs.depth)).toEqual([0, 1, 1, 2]);
		expect(fixed.child(2).child(0).attrs.depth).toBe(0);
	});
	it('Shift+Tab on a nested quote’s first line takes the quote out', () => {
		const view = editorWith(doc(p('a'), quote(1, p('<>b'))));
		press(view, 'Shift-Tab');
		expectDoc(view, doc(p('a'), quote(p('<>b'))));
	});
	it('a nested block draws in by its depth', () => {
		const view = editorWith(doc(p('a'), p(1, 'b'), p(2, 'c')));
		const nested = view.dom.querySelectorAll('.pm-nested');
		expect(nested).toHaveLength(2);
		expect((nested[0] as HTMLElement).dataset.depth).toBe('1');
		expect((nested[0] as HTMLElement).style.marginLeft).toBe('1.5rem');
	});
});
