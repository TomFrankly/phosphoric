// List rows beyond Enter, Backspace and Tab (those are in their own files): numbering, to-do
// boxes, Mod+Enter, Turn into, and lists inside quotes.
// `it.fails` rows are targets: flip them to `it` once built.
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { selectBlocks, turnBlocksInto, type BlockKind } from '../index';
import { bullet, check, doc, editorWith, expectDoc, h1, keyTaken, numbered, p, press, quote, todo, type Case, type TaggedDoc } from '../testing';
import { blockPos } from '../model/blocks';

/** The numbers the rows show, top to bottom (the flat-list plugin's decorations). */
const ordinals = (view: EditorView) => [...view.dom.querySelectorAll('[data-ordinal]')].map((el) => el.getAttribute('data-ordinal'));

describe('numbering', () => {
	const cases: [string, TaggedDoc, string[]][] = [
		['counts numbered rows at one depth', doc(numbered('a'), numbered('b'), numbered('c')), ['1', '2', '3']],
		['counts each depth on its own: 1, a, i', doc(numbered('a'), numbered(1, 'b'), numbered(2, 'c'), numbered(1, 'd'), numbered('e')), ['1', 'a', 'i', 'b', '2']],
		['deeper rows don’t interrupt the count', doc(numbered('a'), bullet(1, 'x'), numbered('b')), ['1', '2']],
		['a paragraph restarts it', doc(numbered('a'), p('x'), numbered('b')), ['1', '1']],
		['a bullet at the same depth restarts it', doc(numbered('a'), bullet('x'), numbered('b')), ['1', '1']],
		['a shallower row restarts the deeper count', doc(numbered('a'), numbered(1, 'b'), numbered('c'), numbered(1, 'd')), ['1', 'a', '2', 'a']],
		['past 26: aa', doc(numbered('a'), ...Array.from({ length: 27 }, () => numbered(1, 'x'))), ['1', ...'abcdefghijklmnopqrstuvwxyz'.split(''), 'aa']],
	];
	it.each(cases)('%s', (_name, d, expected) => expect(ordinals(editorWith(d))).toEqual(expected));

	it('numbers follow an edit (Tab makes a new count)', () => {
		const view = editorWith(doc(numbered('a'), numbered('<>b'), numbered('c')));
		press(view, 'Tab');
		expect(ordinals(view)).toEqual(['1', 'a', '2']);
	});
	it('marks how wide the number is', () => {
		const view = editorWith(doc(...Array.from({ length: 10 }, () => numbered('x'))));
		expect(view.dom.querySelectorAll('[data-digits="2"]').length).toBe(1);
	});

	it('in a quote, rows are numbered as outside', () => {
		expect(ordinals(editorWith(doc(quote(numbered('a'), numbered(1, 'b')), numbered('c'))))).toEqual(['1', 'a', '1']);
	});
});

describe('to-do boxes', () => {
	/**
	 * A press `x` px into a row whose text starts 24px in (the stylesheet's padding, set here: jsdom
	 * loads no CSS and lays nothing out, so every rect is at 0). The default is the box's middle.
	 */
	const pressBox = (view: EditorView, index: number, x = 11) => {
		const row = view.dom.querySelectorAll<HTMLElement>('.flat-list-item')[index];
		row.style.paddingLeft = '24px';
		row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: x, clientY: 0 }));
	};
	it('a press on the box checks it, and again unchecks it', () => {
		const view = editorWith(doc(todo('a'), todo('b')));
		pressBox(view, 1);
		expectDoc(view, doc(todo('a'), todo(true, 'b')));
		pressBox(view, 1);
		expectDoc(view, doc(todo('a'), todo('b')));
	});
	it('a press on the first letter is the text\'s, not the box\'s: the box takes only the space before the text', () => {
		const view = editorWith(doc(todo('a')));
		pressBox(view, 0, 24);
		expectDoc(view, doc(todo('a')));
		pressBox(view, 0, 26);
		expectDoc(view, doc(todo('a')));
		pressBox(view, 0, 23);
		expectDoc(view, doc(todo(true, 'a')));
	});
	it('a press on a bullet does nothing', () => {
		const view = editorWith(doc(bullet('a')));
		pressBox(view, 0);
		expectDoc(view, doc(bullet('a')));
	});
	it('a box press is its own undo step', () => {
		const view = editorWith(doc(todo('a<>')));
		view.dispatch(view.state.tr.insertText('b'));
		pressBox(view, 0);
		press(view, 'Mod-z');
		expectDoc(view, doc(todo('ab')));
	});
	it('typing after a box press is an undo step of its own too', () => {
		const view = editorWith(doc(todo('a<>')));
		pressBox(view, 0);
		view.dispatch(view.state.tr.insertText('b'));
		press(view, 'Mod-z');
		expectDoc(view, doc(todo(true, 'a')));
	});
});

describe('Mod+Enter', () => {
	it('in a paragraph: the keymaps leave it alone', () => {
		const view = editorWith(doc(p('a<>')));
		expect(keyTaken(view, 'Mod-Enter')).toBe(false);
		expectDoc(view, doc(p('a<>')));
	});
	const cases: Case[] = [
		['on a to-do: checks it', doc(todo('a<>')), 'Mod-Enter', doc(todo(true, 'a<>'))],
		['on a checked to-do: unchecks it', doc(todo('p'), todo(1, true, 'a<>')), 'Mod-Enter', doc(todo('p'), todo(1, 'a<>'))],
		['over several to-dos: checks them all unless all are checked', doc(todo('<a>a'), todo(true, 'b'), bullet('c<b>')), 'Mod-Enter', doc(todo(true, '<a>a'), todo(true, 'b'), bullet('c<b>'))],
		['on a to-do in a quote: checks it', doc(quote(todo('a<>'))), 'Mod-Enter', doc(quote(todo(true, 'a<>')))],
	];
	it.each(cases)('%s', check);
	it('on a bullet: the keymaps leave it alone', () => {
		expect(keyTaken(editorWith(doc(bullet('a<>'))), 'Mod-Enter')).toBe(false);
	});
	it('in a block selection, checks every to-do unless all are checked, one undo step', () => {
		const view = editorWith(doc(todo('a'), todo(true, 'b'), p('c')));
		const starts: number[] = [];
		view.state.doc.forEach((_n, pos) => starts.push(pos));
		selectBlocks(view, starts.slice(0, 2));
		press(view, 'Mod-Enter');
		expectDoc(view, doc(todo(true, 'a'), todo(true, 'b'), p('c')));
		press(view, 'Mod-Enter');
		expectDoc(view, doc(todo('a'), todo('b'), p('c')));
		press(view, 'Mod-z');
		expectDoc(view, doc(todo(true, 'a'), todo(true, 'b'), p('c')));
	});
});

describe('Turn into', () => {
	const turn = (d: TaggedDoc, index: number, kind: BlockKind) => {
		const view = editorWith(d);
		turnBlocksInto([blockPos(view.state.doc, index)], kind)(view.state, view.dispatch);
		return view;
	};
	it('a list row into another kind keeps its depth', () => {
		expectDoc(turn(doc(bullet('a'), bullet(1, 'b')), 1, 'todo'), doc(bullet('a'), todo(1, 'b')));
	});
	it('a paragraph into a list row starts at the top', () => {
		expectDoc(turn(doc(bullet('a'), p('b')), 1, 'ordered'), doc(bullet('a'), numbered('b')));
	});
	it('a row into a heading keeps its depth and its children', () => {
		expectDoc(turn(doc(bullet('a'), bullet(1, 'b'), bullet(2, 'c')), 1, 'h1'), doc(bullet('a'), h1(1, 'b'), bullet(2, 'c')));
	});
});

describe('lists in a quote', () => {
	// They work as outside; Enter, Backspace, Tab and shortcuts are in their own files too.
	const cases: Case[] = [
		['Enter splits a row in the quote', doc(quote(bullet('a<>b'))), 'Enter', doc(quote(bullet('a'), bullet('<>b')))],
		['Tab indents a row', doc(quote(bullet('a'), bullet('<>b'))), 'Tab', doc(quote(bullet('a'), bullet(1, '<>b')))],
		['Backspace at a top row’s start makes it text there', doc(quote(bullet('<>a'))), 'Backspace', doc(quote(p('<>a')))],
		['Backspace at a nested row’s start makes it text at the same indent', doc(quote(bullet('a'), bullet(1, '<>b'))), 'Backspace', doc(quote(bullet('a'), p(1, '<>b')))],
		['Enter in an empty top row makes it a paragraph; its children stay', doc(quote(bullet('<>'), bullet(1, 'c'))), 'Enter', doc(quote(p('<>'), bullet(1, 'c')))],
	];
	it.each(cases)('%s', check);
});
