/**
 * Block ids and the normalizer in a real editor: ids appear on the first
 * change, a new block gets a new one, Turn into and moves keep them, copies and pastes get new
 * ones, undo brings them back; a change that leaves a row too deep is settled in the same step.
 */
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { duplicateBlocks, moveBlocks, turnBlocksInto } from '../extensions/block-commands';
import { docFrom } from '../presets/page';
import { bullet, caretAt, doc, editorWith, expectDoc, p, paste, press, type, type TaggedDoc } from '../testing';
import { idBlocks } from '../model/ids';

const ids = (view: EditorView) => idBlocks(view.state.doc).map((b) => b.id);
/** An editor over a page read from JSON, so its blocks have ids from the start. */
const opened = (built: TaggedDoc) => editorWith({ node: docFrom(built.node.toJSON()), tags: {} });

describe('block ids', () => {
	it('every block has one after the first change, all different', () => {
		const view = editorWith(doc(p('a<>'), p('b'), bullet('c')));
		type(view, 'x');
		const list = ids(view);
		expect(list.every((id) => /^[0-9a-z]{10}$/.test(id ?? ''))).toBe(true);
		expect(new Set(list).size).toBe(3);
	});

	it('Enter: the block keeps its id, the new one gets its own', () => {
		const view = opened(doc(p('ab'), p('c')));
		const [a, c] = ids(view);
		caretAt(view, 2);
		press(view, 'Enter');
		const after = ids(view);
		expect(after[0]).toBe(a);
		expect(after[2]).toBe(c);
		expect(after[1]).not.toBe(a);
		expect(new Set(after).size).toBe(3);
	});

	it('Turn into keeps the id', () => {
		const view = opened(doc(p('a'), p('b')));
		const before = ids(view);
		turnBlocksInto([0], 'h1')(view.state, view.dispatch);
		expect(view.state.doc.child(0).type.name).toBe('heading');
		expect(ids(view)).toEqual(before);
	});

	it('a typed # (an input rule) keeps the id', () => {
		const view = opened(doc(p('a'), p('b')));
		const before = ids(view);
		caretAt(view, 1);
		type(view, '# ');
		expect(view.state.doc.child(0).type.name).toBe('heading');
		expect(ids(view)).toEqual(before);
	});

	it('a moved block keeps its id', () => {
		const view = opened(doc(p('a'), p('b')));
		const [a, b] = ids(view);
		moveBlocks('down', [0])(view.state, view.dispatch);
		expect(view.state.doc.child(1).textContent).toBe('a');
		expect(ids(view)).toEqual([b, a]);
	});

	it('Duplicate: the original keeps its id, the copy gets a new one', () => {
		const view = opened(doc(p('a'), p('b')));
		const [a, b] = ids(view);
		duplicateBlocks([0])(view.state, view.dispatch);
		const after = ids(view);
		expect(after[0]).toBe(a);
		expect(after[2]).toBe(b);
		expect(after[1]).not.toBe(a);
	});

	it('a paste of copied blocks gets new ids', () => {
		const view = opened(doc(p('a'), p('b')));
		const before = ids(view);
		caretAt(view, view.state.doc.content.size - 1);
		paste(view, { html: '<p>x</p><p>y</p>', text: 'x\ny' });
		const after = ids(view);
		expect(new Set(after).size).toBe(after.length);
		expect(after.filter((id) => before.includes(id))).toEqual(before);
	});

	it('undo brings a deleted block back with its id', () => {
		const view = opened(doc(p('a'), p('b')));
		const before = ids(view);
		view.dispatch(view.state.tr.delete(0, view.state.doc.child(0).nodeSize));
		expect(ids(view)).toEqual([before[1]]);
		press(view, 'Mod-z');
		expect(ids(view)).toEqual(before);
	});
});

describe('the normalizer after a change', () => {
	it('a row left too deep when the row above goes is pulled up', () => {
		const view = editorWith(doc(bullet('a'), bullet(1, 'b'), bullet(2, 'c')));
		view.dispatch(view.state.tr.delete(0, view.state.doc.child(0).nodeSize));
		expectDoc(view, doc(bullet('b'), bullet(1, 'c')));
	});

	it('a page emptied by a change keeps one empty paragraph', () => {
		const view = editorWith(doc(p('a'), p('b')));
		view.dispatch(view.state.tr.delete(0, view.state.doc.content.size));
		expectDoc(view, doc(p('')));
	});
});
