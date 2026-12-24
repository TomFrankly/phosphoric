/**
 * What a grip drag does when it lands, without the pointer: the drop rules in
 * extensions/block-handles/drop.ts. The pointer (depth from x, the line, the ghost, Alt) is
 * apps/catalog/tests/editor-drag.spec.ts.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { undo } from '../extensions/history';
import { dropBlocks, dropDepths, type DropTarget } from '../extensions/block-handles';
import { blockPos } from '../model/blocks';
import { idBlocks } from '../model/ids';
import { docFrom } from '../presets/page';
import { bullet, doc, editorWith, expectDoc, h1, numbered, p, quote, toggle, type TaggedDoc } from '../testing';

/** Between children `index - 1` and `index` of the document. */
const before = (view: EditorView, index: number) => blockPos(view.state.doc, index);
/** Between children `index - 1` and `index` of the quote at child `q`. */
const inQuote = (view: EditorView, q: number, index: number) => blockPos(view.state.doc, q) + 1 + blockPos(view.state.doc.child(q), index);
const drop = (view: EditorView, indices: number[], target: DropTarget, copy = false) => {
	const tr = dropBlocks(view.state, indices.map((i) => before(view, i)), target, { copy });
	if (tr) view.dispatch(tr);
	return !!tr;
};
const ids = (view: EditorView) => idBlocks(view.state.doc).map((b) => b.id);
/** An editor over a page read from JSON, so its blocks have ids from the start. */
const opened = (built: TaggedDoc) => editorWith({ node: docFrom((built.node as PMNode).toJSON()), tags: {} });

describe('a drop moves blocks', () => {
	it('to a place between two blocks, the rows nested under a row with it', () => {
		const view = editorWith(doc(p('a'), bullet('one'), bullet(1, 'one.a'), p('b')));
		drop(view, [1], { at: before(view, 4), depth: null });
		expectDoc(view, doc(p('a'), p('b'), bullet('one'), bullet(1, 'one.a')));
	});

	it('nowhere when it lands on its own place at its own depth', () => {
		const view = editorWith(doc(p('a'), bullet('one'), p('b')));
		expect(drop(view, [1], { at: before(view, 2), depth: 0 })).toBe(false);
	});

	it('is one undo step', () => {
		const view = editorWith(doc(p('a'), p('b'), p('c')));
		drop(view, [0], { at: before(view, 3), depth: null });
		expectDoc(view, doc(p('b'), p('c'), p('a')));
		undo(view.state, view.dispatch);
		expectDoc(view, doc(p('a'), p('b'), p('c')));
	});

	it('keeps the blocks’ ids', () => {
		const view = opened(doc(p('a'), p('b'), p('c')));
		const [a, b, c] = ids(view);
		drop(view, [0], { at: before(view, 3), depth: null });
		expect(ids(view)).toEqual([b, c, a]);
	});
});

describe('the depth a dragged row lands at (from the pointer’s x)', () => {
	const nested = () => doc(numbered('one'), numbered(1, 'one.a'), numbered(2, 'one.a.i'), p('end'), numbered('two'), numbered(1, 'two.a'));

	it('at the end of a nested run, anything from 0 to the row above + 1', () => {
		const view = editorWith(nested());
		expect(dropDepths(view.state.doc, [before(view, 4)], before(view, 3))).toEqual({ min: 0, max: 3 });
	});

	it('above a nested row, no shallower than that row − 1', () => {
		const view = editorWith(doc(numbered('one'), numbered(1, 'one.a'), numbered(2, 'one.a.i'), numbered('two')));
		expect(dropDepths(view.state.doc, [before(view, 3)], before(view, 2))).toEqual({ min: 1, max: 2 });
	});

	it('the dragged rows themselves don’t count as neighbors', () => {
		const view = editorWith(doc(numbered('one'), numbered(1, 'one.a'), numbered('two')));
		// One.a's own place: the row above is "one", the row below "two".
		expect(dropDepths(view.state.doc, [before(view, 1)], before(view, 1))).toEqual({ min: 0, max: 1 });
	});

	it('the row takes the picked depth and its nested rows move with it', () => {
		const view = editorWith(nested());
		drop(view, [4], { at: before(view, 3), depth: 2 });
		expectDoc(view, doc(numbered('one'), numbered(1, 'one.a'), numbered(2, 'one.a.i'), numbered(2, 'two'), numbered(3, 'two.a'), p('end')));
	});

	it('on its own place at another depth, it only changes depth (dragging sideways indents)', () => {
		const view = editorWith(doc(bullet('one'), bullet('two'), bullet(1, 'two.a')));
		drop(view, [1], { at: before(view, 1), depth: 1 });
		expectDoc(view, doc(bullet('one'), bullet(1, 'two'), bullet(2, 'two.a')));
	});

	it('the rows after the drop settle under it', () => {
		const view = editorWith(doc(p('a'), bullet('one'), bullet(1, 'one.a'), p('b')));
		// A paragraph dropped between "one" and its nested row: one.a stays nested, now under the paragraph.
		drop(view, [0], { at: before(view, 2), depth: null });
		expectDoc(view, doc(bullet('one'), p('a'), bullet(1, 'one.a'), p('b')));
	});
});

describe('Alt duplicates instead of moving', () => {
	it('copies land at the target and the blocks stay where they were', () => {
		const view = editorWith(doc(bullet('one'), bullet(1, 'one.a'), p('b')));
		drop(view, [0], { at: before(view, 3), depth: null }, true);
		expectDoc(view, doc(bullet('one'), bullet(1, 'one.a'), p('b'), bullet('one'), bullet(1, 'one.a')));
	});

	it('on their own place too: right after themselves', () => {
		const view = editorWith(doc(p('a'), p('b')));
		drop(view, [0], { at: before(view, 1), depth: null }, true);
		expectDoc(view, doc(p('a'), p('a'), p('b')));
	});

	it('the originals keep their ids, the copies get new ones', () => {
		const view = opened(doc(p('a'), p('b')));
		const [a, b] = ids(view);
		drop(view, [0], { at: before(view, 2), depth: null }, true);
		const after = ids(view);
		expect(after.slice(0, 2)).toEqual([a, b]);
		expect(after[2]).not.toBe(a);
		expect(new Set(after).size).toBe(3);
	});
});

describe('the depth any dragged block lands at', () => {
	it('a paragraph may nest under the block above', () => {
		const view = editorWith(doc(p('Title'), p('a'), p('b')));
		expect(dropDepths(view.state.doc, [before(view, 2)], before(view, 1))).toEqual({ min: 0, max: 1 });
	});

	it('not under a plain heading: only a toggle heading takes children, as in Notion', () => {
		const plain = editorWith(doc(h1('Title'), p('a'), p('b')));
		expect(dropDepths(plain.state.doc, [before(plain, 2)], before(plain, 1))).toEqual({ min: 0, max: 0 });
		// A nested heading: level with it, no deeper.
		const nested = editorWith(doc(p('x'), h1(1, 'Title'), p('a'), p('b')));
		expect(dropDepths(nested.state.doc, [before(nested, 3)], before(nested, 2))).toEqual({ min: 0, max: 1 });
		// A toggle (a toggle heading is one, its title a heading) takes them.
		const folding = editorWith(doc(toggle('Title', p('in')), p('a'), p('b')));
		expect(dropDepths(folding.state.doc, [before(folding, 2)], before(folding, 1))).toEqual({ min: 0, max: 1 });
	});

	it('a paragraph takes the picked depth, the blocks nested under it moving with it', () => {
		const view = editorWith(doc(p('a'), p('b'), p(1, 'b.1'), p('c')));
		drop(view, [1], { at: before(view, 4), depth: 1 });
		expectDoc(view, doc(p('a'), p('c'), p(1, 'b'), p(2, 'b.1')));
	});

	it('dragged sideways on its own place, a paragraph nests', () => {
		const view = editorWith(doc(p('a'), p('b')));
		drop(view, [1], { at: before(view, 1), depth: 1 });
		expectDoc(view, doc(p('a'), p(1, 'b')));
	});

	it('a nested paragraph dragged out to the top takes its children along', () => {
		const view = editorWith(doc(p('a'), p(1, 'b'), p(2, 'c'), p('d')));
		drop(view, [1], { at: before(view, 4), depth: 0 });
		expectDoc(view, doc(p('a'), p('d'), p('b'), p(1, 'c')));
	});
});

describe('a drop into a quote', () => {
	it('lands between its blocks and the quote stays whole', () => {
		const view = editorWith(doc(p('x'), quote(p('a'), p('b'))));
		drop(view, [0], { at: inQuote(view, 1, 1), depth: null });
		expectDoc(view, doc(quote(p('a'), p('x'), p('b'))));
	});

	it('list rows settle under the quote’s block above them', () => {
		const view = editorWith(doc(bullet('one'), bullet(1, 'one.a'), quote(p('a'))));
		drop(view, [0], { at: inQuote(view, 2, 1), depth: null });
		expectDoc(view, doc(quote(p('a'), bullet('one'), bullet(1, 'one.a'))));
	});

	it('never into a quote that is itself dragged', () => {
		const view = editorWith(doc(quote(p('a'), p('b')), p('c')));
		expect(drop(view, [0], { at: inQuote(view, 0, 1), depth: null })).toBe(false);
	});
});
