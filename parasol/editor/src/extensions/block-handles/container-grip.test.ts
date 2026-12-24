/**
 * The grip in a container block whose first line is its own first block (a quote, a callout), as
 * Notion does it: the grip beside the first line acts on the whole container, later blocks inside
 * get their own grip, and every one of those grips sits at the same x, in the page's gutter left of
 * the container. A toggle's first line is its summary, so its blocks keep their own grips, as a
 * column's do.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it } from 'vitest';
import { callout, column, columns, doc, editorWith, p, quote, toggle, type TaggedDoc } from '../../testing';
import { gripBlock } from './geometry';
import { releaseBlockMenu } from './handles';

const real = Element.prototype.getBoundingClientRect;
afterEach(() => {
	Element.prototype.getBoundingClientRect = real;
});

/** Child `i` of the node at `pos` (the document at -1): where it starts. */
function childPos(d: PMNode, pos: number, i: number): number {
	const node = pos < 0 ? d : d.nodeAt(pos)!;
	let at = pos + 1;
	for (let k = 0; k < i; k++) at += node.child(k).nodeSize;
	return at;
}

/** An editor over `built`, its container (the page's first block) laid out at x 100 with its blocks at x 124, 30px a line. */
function laidOut(built: TaggedDoc) {
	const menus: number[] = [];
	const view = editorWith(built, { editor: { blockMenu: { onmenu: ({ pos }: { pos: number }) => menus.push(pos) } } });
	const { doc: d } = view.state;
	const host = view.dom.parentElement!;
	const outer = d.child(0);
	const boxes = new Map<Element, DOMRect>([
		[host, new DOMRect(0, 0, 800, 400)],
		[view.dom, new DOMRect(0, 0, 800, 400)],
		[view.nodeDOM(0) as Element, new DOMRect(100, 0, 600, outer.childCount * 30)],
	]);
	outer.forEach((_, __, i) => boxes.set(view.nodeDOM(childPos(d, 0, i)) as Element, new DOMRect(124, i * 30, 570, 24)));
	boxes.set(view.nodeDOM(outer.nodeSize) as Element, new DOMRect(100, outer.childCount * 30 + 10, 600, 24));
	Element.prototype.getBoundingClientRect = function (this: Element) {
		return boxes.get(this) ?? new DOMRect();
	};
	return { view, menus };
}

const gripOf = (view: EditorView) => view.dom.parentElement!.querySelector<HTMLButtonElement>('.pm-grip')!;

/** Points at (x, y) and clicks the grip that shows: where its menu opened, and the grip's left. */
function gripAt(view: EditorView, menus: number[], x: number, y: number) {
	document.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true }));
	const grip = gripOf(view);
	expect(grip.hidden).toBe(false);
	grip.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 0, clientY: 0, bubbles: true }));
	document.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: 0, clientY: 0, bubbles: true }));
	const opened = { pos: menus.at(-1), left: grip.style.left };
	// The menu closes: the grip follows the pointer again.
	releaseBlockMenu(view);
	return opened;
}

describe('the grip in a quote or a callout', () => {
	for (const [name, build] of [
		['quote', () => doc(quote(p('first'), p('second')), p('after'))],
		['callout', () => doc(callout(p('first'), p('second')), p('after'))],
	] as const) {
		it(`${name}: the first line's grip is the ${name}'s, the second line's its own, both at one x`, () => {
			const { view, menus } = laidOut(build());
			const first = gripAt(view, menus, 150, 12);
			expect(first.pos).toBe(0);
			const second = gripAt(view, menus, 150, 42);
			expect(second.pos).toBe(childPos(view.state.doc, 0, 1));
			// The page's gutter, left of the container (at x 100), not of its blocks (at x 124).
			expect(first.left).toBe('78px');
			expect(second.left).toBe(first.left);
			// A block on the page lines up with them.
			expect(gripAt(view, menus, 150, 72).left).toBe(first.left);
		});
	}

	it('the caret in a quote’s first line shows the quote’s grip', () => {
		const { view } = laidOut(doc(quote(p('first'), p('second')), p('after')));
		const d = view.state.doc;
		expect(gripBlock(d, 1)).toBe(0);
		expect(gripBlock(d, childPos(d, 0, 1))).toBe(childPos(d, 0, 1));
	});
});

describe('which containers own their first line', () => {
	it('a quote that opens a quote: the outer quote', () => {
		const d = doc(quote(quote(p('a'), p('b')), p('c'))).node as PMNode;
		expect(gripBlock(d, 2)).toBe(0);
		expect(gripBlock(d, 1)).toBe(0);
		expect(gripBlock(d, childPos(d, 1, 1))).toBe(childPos(d, 1, 1));
	});

	it('a toggle (its summary is its first line) and a column (not a block) keep their first block’s grip', () => {
		const t = doc(toggle('Title', p('inside'))).node as PMNode;
		const inside = childPos(t, 0, 1);
		expect(gripBlock(t, inside)).toBe(inside);
		const c = doc(columns(column(p('left')), column(p('right')))).node as PMNode;
		const left = childPos(c, 1, 0);
		expect(gripBlock(c, left)).toBe(left);
	});
});
