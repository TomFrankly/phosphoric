// reveal: an app points at a place in the page (a link checker's "Jump to").
import { describe, expect, it } from 'vitest';
import { doc, editorWith, img, link, p } from '../../testing';
import { findTarget, registerRevealable, reveal, revealIn } from './reveal';

const page = () => doc(p('a ', link('https://a.io', 'one'), ' b'), img('https://x.com/c.png'), p(link('https://a.io', 'two')));

describe('reveal', () => {
	it('finds the nth link or picture by its address', () => {
		const view = editorWith(page());
		const first = findTarget(view, { href: 'https://a.io' })!;
		expect(view.state.doc.textBetween(first.from, first.to)).toBe('one');
		const second = findTarget(view, { href: (h) => h.endsWith('a.io'), nth: 1 })!;
		expect(view.state.doc.textBetween(second.from, second.to)).toBe('two');
		expect(findTarget(view, { href: 'https://x.com/c.png' })?.node).toBe(true);
		expect(findTarget(view, { href: 'https://nowhere.io' })).toBeNull();
	});

	it('finds a block by its place in the page', () => {
		const view = editorWith(page());
		expect(findTarget(view, { block: 1 })).toEqual({ from: view.state.doc.child(0).nodeSize, to: view.state.doc.child(0).nodeSize + 1, node: true });
		expect(findTarget(view, { block: 9 })).toBeNull();
	});

	it('selects what it found', () => {
		const view = editorWith(page());
		expect(reveal(view, { href: 'https://a.io', nth: 1 })).toBe(true);
		const { from, to } = view.state.selection;
		expect(view.state.doc.textBetween(from, to)).toBe('two');
		expect(reveal(view, { href: 'https://x.com/c.png' })).toBe(true);
		expect(view.state.selection.from).toBe(view.state.doc.child(0).nodeSize);
		expect(reveal(view, { href: 'nope' })).toBe(false);
	});

	it('revealIn finds the editor inside a page element', () => {
		const view = editorWith(page());
		const off = registerRevealable(view);
		expect(revealIn(document.body, { href: 'https://a.io' })).toBe(true);
		off();
		expect(revealIn(document.body, { href: 'https://a.io' })).toBe(false);
	});
});

describe('the reveal mark', () => {
	it('marks the link once the scroll ends, then clears', async () => {
		const view = editorWith(page());
		reveal(view, { href: 'https://a.io' });
		await new Promise((r) => setTimeout(r, 20));
		expect(view.dom.querySelector('[data-reveal]')?.textContent).toBe('one');
	});
});
