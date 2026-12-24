// ↑ ↓ from a selected block, as in Notion: ↓ to the start of the next block, or that block
// selected when it holds no text; ↑ to the end of the block above the same way. Before, the gap
// cursor stopped between two pictures first (a caret drawn nowhere), and the next press went on.
import { afterEach, describe, it, vi } from 'vitest';
import type { EditorView } from 'prosemirror-view';
import { check, doc, editorWith, expectDoc, h1, hr, img, page, p, press, quote, type Case } from '../testing';

describe('arrows from a selected block', () => {
	const cases: Case[] = [
		['↓ from a picture: the start of the paragraph under it', doc(p('a'), '<node>', img(), p('bc')), 'ArrowDown', doc(p('a'), img(), p('<>bc'))],
		['↑ from a picture: the end of the paragraph above it', doc(p('ab'), '<node>', img(), p('c')), 'ArrowUp', doc(p('ab<>'), img(), p('c'))],
		['↓ from a picture to a picture: the next one selected', doc(p('a'), '<node>', img('one.png'), img('two.png'), p('b')), 'ArrowDown', doc(p('a'), img('one.png'), '<node>', img('two.png'), p('b'))],
		['↑ from a picture to a picture: the one above selected', doc(p('a'), img('one.png'), '<node>', img('two.png'), p('b')), 'ArrowUp', doc(p('a'), '<node>', img('one.png'), img('two.png'), p('b'))],
		['↓ twice past two pictures: into the text under them', doc(p('a'), '<node>', img('one.png'), img('two.png'), p('bc')), ['ArrowDown', 'ArrowDown'], doc(p('a'), img('one.png'), img('two.png'), p('<>bc'))],
		['↓ from a divider to a divider: the next one selected', doc(p('a'), '<node>', hr(), hr(), p('b')), 'ArrowDown', doc(p('a'), hr(), '<node>', hr(), p('b'))],
		['↑ from a divider to a divider: the one above selected', doc(p('a'), hr(), '<node>', hr(), p('b')), 'ArrowUp', doc(p('a'), '<node>', hr(), hr(), p('b'))],
		['↓ from a page block to a page block: the next one selected', doc(h1('Pages'), '<node>', page('one'), page('two'), p('b')), 'ArrowDown', doc(h1('Pages'), page('one'), '<node>', page('two'), p('b'))],
		['↑ from a page block: the end of the heading above', doc(h1('Pages'), '<node>', page('one'), page('two')), 'ArrowUp', doc(h1('Pages<>'), page('one'), page('two'))],
		['↓ from a picture onto a page block: it is selected', doc('<node>', img(), page('one')), 'ArrowDown', doc(img(), '<node>', page('one'))],
		['↓ from a picture in a quote: the text after the quote', doc(quote('<node>', img()), p('b')), 'ArrowDown', doc(quote(img()), p('<>b'))],
		['↓ from a picture onto a quote: the start of its text', doc('<node>', img(), quote(p('b'))), 'ArrowDown', doc(img(), quote(p('<>b')))],
	];
	it.each(cases)('%s', check);
});

// Chrome resets a selected block's DOM range to the page's start on the next key when the blocks on
// both sides hold no text; caret-first puts it back instead of reading it (the browser half is
// apps/catalog/tests/editor-arrows.spec.ts).
describe('the browser’s reset of a selected block', () => {
	const atStart = (view: EditorView) => {
		view.focus();
		const text = view.dom.querySelector('p')!.firstChild!;
		getSelection()!.collapse(text, 0);
	};
	/** As the browser tells of it, some time after the focus (ProseMirror puts back a reset that comes with that). */
	const told = () => {
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 1000 });
		document.dispatchEvent(new Event('selectionchange'));
	};
	afterEach(() => void vi.useRealTimers());
	it('a key finds the caret at the page’s start: the block stays selected, and ↓ goes on from it', () => {
		const view = editorWith(doc(p('a'), img('one.png'), '<node>', img('two.png'), img('three.png')));
		atStart(view);
		press(view, 'Shift');
		expectDoc(view, doc(p('a'), img('one.png'), '<node>', img('two.png'), img('three.png')));
		atStart(view);
		press(view, 'ArrowDown');
		expectDoc(view, doc(p('a'), img('one.png'), img('two.png'), '<node>', img('three.png')));
	});
	it('the browser tells of it before the key: the block stays selected', () => {
		const view = editorWith(doc(p('a'), img('one.png'), '<node>', img('two.png'), img('three.png')));
		atStart(view);
		told();
		expectDoc(view, doc(p('a'), img('one.png'), '<node>', img('two.png'), img('three.png')));
		press(view, 'ArrowDown');
		expectDoc(view, doc(p('a'), img('one.png'), img('two.png'), '<node>', img('three.png')));
	});
	it('a key the browser moves the caret with (⌘↑, Home): the caret goes there', () => {
		const view = editorWith(doc(p('ab'), img('one.png'), '<node>', img('two.png')));
		view.focus();
		press(view, 'Shift');
		atStart(view);
		told();
		expectDoc(view, doc(p('<>ab'), img('one.png'), img('two.png')));
	});
	it('a press put the caret there: the key acts on it', () => {
		const view = editorWith(doc(p('ab'), img('one.png'), '<node>', img('two.png')));
		view.dom.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
		view.dom.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
		atStart(view);
		press(view, 'Shift');
		expectDoc(view, doc(p('<>ab'), img('one.png'), img('two.png')));
	});
});

describe('Alt+← and Alt+→ off a Mac: a word, never the browser’s Back', () => {
	const cases: Case[] = [
		['Alt+← to the word’s start', doc(p('one two<>')), 'Alt-ArrowLeft', doc(p('one <>two'))],
		['Alt+← over the space before', doc(p('one <>two')), 'Alt-ArrowLeft', doc(p('<>one two'))],
		['Alt+→ past the word and its space', doc(p('<>one two')), 'Alt-ArrowRight', doc(p('one <>two'))],
	];
	it.each(cases)('%s', check);
});
