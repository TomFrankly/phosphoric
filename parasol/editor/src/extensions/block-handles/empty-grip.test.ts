/**
 * An empty page's one line: its grip shows while the pointer is over it, as Notion's does (so the
 * gutter beside an empty field reads as the grip's room), and not for the caret alone. Once its menu
 * is open it stays, wherever the pointer goes, since the menu hangs from it.
 */
import { TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it } from 'vitest';
import { doc, editorWith, p } from '../../testing';
import { releaseBlockMenu } from './handles';

const real = Element.prototype.getBoundingClientRect;
afterEach(() => {
	Element.prototype.getBoundingClientRect = real;
	document.dispatchEvent(new MouseEvent('mousemove', { clientX: -500, clientY: -500, bubbles: true }));
});

/** An empty page, laid out. */
function emptyPage() {
	return layOut(editorWith(doc(p('')), { editor: { blockMenu: { onmenu: () => {} } } }));
}

/** Lays the page out at x 100, its one line 24px tall at the top. */
function layOut(view: ReturnType<typeof editorWith>) {
	const boxes = new Map<Element, DOMRect>([
		[view.dom.parentElement!, new DOMRect(0, 0, 800, 400)],
		[view.dom, new DOMRect(0, 0, 800, 400)],
		[view.nodeDOM(0) as Element, new DOMRect(100, 0, 600, 24)],
	]);
	Element.prototype.getBoundingClientRect = function (this: Element) {
		return boxes.get(this) ?? new DOMRect();
	};
	return view;
}

const gripOf = (view: { dom: HTMLElement }) => view.dom.parentElement!.querySelector<HTMLButtonElement>('.pm-grip')!;
const point = (x: number, y: number) => document.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true }));

describe('the grip on an empty page', () => {
	it('shows beside the empty line while the pointer is over it', () => {
		const view = emptyPage();
		expect(gripOf(view).hidden).toBe(true);
		point(150, 12);
		expect(gripOf(view).hidden).toBe(false);
		point(150, 300);
		expect(gripOf(view).hidden).toBe(true);
	});

	it('stays, marked open, while its menu is open and the pointer goes elsewhere', () => {
		let opened = 0;
		const view = editorWith(doc(p('')), { editor: { blockMenu: { onmenu: () => opened++ } } });
		layOut(view);
		point(150, 12);
		const grip = gripOf(view);
		grip.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 90, clientY: 12, bubbles: true }));
		document.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: 90, clientY: 12, bubbles: true }));
		expect(opened).toBe(1);
		// Down toward the menu's lower rows, out of the line and then out of the page.
		point(150, 300);
		point(150, 600);
		expect(grip.hidden).toBe(false);
		expect(grip.getAttribute('aria-expanded')).toBe('true');
		releaseBlockMenu(view);
		expect(grip.hidden).toBe(true);
	});

	it('stays hidden for the caret alone', () => {
		const view = emptyPage();
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
		view.focus();
		view.dispatch(view.state.tr);
		expect(gripOf(view).hidden).toBe(true);
	});
});
