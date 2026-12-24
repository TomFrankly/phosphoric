/**
 * The block box cache against a made-up layout (jsdom lays nothing out): measured once per
 * layout, moved by a scroll, measured again after a change or when the page changes size, and the
 * grip's block under the pointer found by binary search as the old scan found it.
 */
import type { EditorView } from 'prosemirror-view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { blockAtPoint } from '../extensions/block-handles/geometry';
import { docContainer } from '../model/blocks';
import { doc, editorWith, p, quote } from '../testing';
import { drawnBlocks, firstWhere, type DrawnBlock } from './rects';

const LINE = 20;
let view: EditorView;
/** How far the page is scrolled (every box moves up by it). */
let scrolled = 0;
let measured = 0;
const real = Element.prototype.getBoundingClientRect;

/** Lays the page's blocks out one under the other, LINE px each (a quote's lines inside it). */
function layOut() {
	let y = 0;
	const tops = new Map<Element, [number, number]>();
	const place = (el: Element) => {
		const top = y;
		const inner = el.tagName === 'BLOCKQUOTE' ? [...el.children] : [];
		if (inner.length) for (const c of inner) place(c);
		else y += LINE;
		tops.set(el, [top, y]);
	};
	for (const el of view.dom.children) place(el);
	tops.set(view.dom, [0, y]);
	Element.prototype.getBoundingClientRect = function (this: Element) {
		const t = tops.get(this);
		if (!t) return new DOMRect();
		if (this !== view.dom) measured++;
		return new DOMRect(0, t[0] - scrolled, 600, t[1] - t[0]);
	};
}

beforeEach(() => {
	scrolled = 0;
	measured = 0;
	view = editorWith(doc(p('one'), p('two'), quote(p('q1'), p('q2')), p('three')));
	layOut();
});
afterEach(() => {
	Element.prototype.getBoundingClientRect = real;
});

const tops = (list: readonly (DrawnBlock | null)[]) => list.map((b) => b && b.rect.top);

describe('block boxes', () => {
	it('are each block of a container, in order, as view.nodeDOM finds them', () => {
		const list = drawnBlocks(view, docContainer(view.state.doc));
		expect(list.map((b) => b?.pos)).toEqual([0, 5, 10, 20]);
		list.forEach((b) => expect(b!.dom).toBe(view.nodeDOM(b!.pos)));
		expect(tops(list)).toEqual([0, 20, 40, 80]);
	});

	it('are measured once, until the document changes', () => {
		const c = () => docContainer(view.state.doc);
		const first = drawnBlocks(view, c());
		expect(measured).toBe(4);
		expect(drawnBlocks(view, c())).toBe(first);
		expect(measured).toBe(4);
		view.dispatch(view.state.tr.insert(0, view.state.schema.nodes.paragraph.create()));
		layOut();
		const again = drawnBlocks(view, c());
		expect(again).not.toBe(first);
		expect(again.map((b) => b?.pos)).toEqual([0, 2, 7, 12, 22]);
		expect(tops(again)).toEqual([0, 20, 40, 60, 100]);
	});

	it('are kept through typing in a block, only that block measured again', () => {
		const c = () => docContainer(view.state.doc);
		// The first change gives every block its id (a page an app reads has them already).
		view.dispatch(view.state.tr.insertText('x', 1));
		view.dispatch(view.state.tr.delete(1, 2));
		layOut();
		const first = drawnBlocks(view, c());
		expect(measured).toBe(4);
		// Two letters typed at the end of "two" (the editor keeps its height).
		view.dispatch(view.state.tr.insertText('ab', 9));
		layOut();
		measured = 0;
		const again = drawnBlocks(view, c());
		expect(measured).toBe(1);
		expect(again.map((b) => b?.pos)).toEqual([0, 5, 12, 22]);
		expect(tops(again)).toEqual(tops(first));
		again.forEach((b) => expect(b!.dom).toBe(view.nodeDOM(b!.pos)));
		// An edit that adds a block measures the page again.
		view.dispatch(view.state.tr.split(3));
		layOut();
		measured = 0;
		expect(drawnBlocks(view, c()).map((b) => b?.pos)).toEqual([0, 4, 7, 14, 24]);
		expect(measured).toBe(5);
	});

	it('move with a scroll without measuring again', () => {
		drawnBlocks(view, docContainer(view.state.doc));
		const before = measured;
		scrolled = 30;
		const list = drawnBlocks(view, docContainer(view.state.doc));
		expect(measured).toBe(before);
		expect(tops(list)).toEqual([-30, -10, 10, 50]);
	});

	it('are measured again when the page changes size (a picture loads, a section shows)', () => {
		const first = drawnBlocks(view, docContainer(view.state.doc));
		const quoteEl = view.nodeDOM(10) as HTMLElement;
		quoteEl.append(document.createElement('span'));
		// The quote grows a line: the page is taller.
		const tall = Element.prototype.getBoundingClientRect;
		Element.prototype.getBoundingClientRect = function (this: Element) {
			const r = tall.call(this);
			return this === view.dom ? new DOMRect(r.x, r.y, r.width, r.height + LINE) : r;
		};
		expect(drawnBlocks(view, docContainer(view.state.doc))).not.toBe(first);
	});

	it('give the grip the block under the pointer, a quote line right of its grip', () => {
		expect(blockAtPoint(view, 100, 5, 30)).toBe(0);
		expect(blockAtPoint(view, 100, 25, 30)).toBe(5);
		// A quote's first line is the quote's.
		expect(blockAtPoint(view, 100, 45, 30)).toBe(10);
		expect(blockAtPoint(view, 100, 65, 30)).toBe(15);
		// Left of a quote line's grip: the quote.
		expect(blockAtPoint(view, -40, 65, 30)).toBe(10);
		expect(blockAtPoint(view, 100, 85, 30)).toBe(20);
		// A little above the first block counts as it; below the last, nothing.
		expect(blockAtPoint(view, 100, -3, 30)).toBe(0);
		expect(blockAtPoint(view, 100, -10, 30)).toBe(-1);
		expect(blockAtPoint(view, 100, 101, 30)).toBe(-1);
	});
});

describe('firstWhere', () => {
	const at = (top: number) => ({ pos: top, dom: null as unknown as HTMLElement, rect: { top, bottom: top + 10, left: 0, right: 10, width: 10, height: 10 } });
	it('finds the first drawn block a test holds for, passing over blocks with no box', () => {
		const list = [at(0), null, null, at(20), null, at(40), at(50)];
		expect(firstWhere(list, (b) => b.rect.top >= 0)).toBe(0);
		expect(firstWhere(list, (b) => b.rect.top > 0)).toBe(3);
		expect(firstWhere(list, (b) => b.rect.top > 20)).toBe(5);
		expect(firstWhere(list, (b) => b.rect.top > 45)).toBe(6);
		expect(firstWhere(list, (b) => b.rect.top > 50)).toBe(7);
		expect(firstWhere([null, null], () => true)).toBe(2);
		expect(firstWhere([], () => true)).toBe(0);
	});
});
