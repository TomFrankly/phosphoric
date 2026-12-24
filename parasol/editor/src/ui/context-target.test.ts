// What a right-click lands on, for the editor's right-click menu (context-target.ts).
import { TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { selectBlocks, selectedBlocks } from '../index';
import { doc, editorWith, img, p } from '../testing';
import { contextTarget } from './context-target';

describe('contextTarget', () => {
	it('inside the text selection: the selection stays', () => {
		const view = editorWith(doc(p('a <a>word<b> b')));
		const t = contextTarget(view.state, 5);
		expect(t.kind).toBe('text');
		expect(t.kind === 'text' && [t.selection.from, t.selection.to]).toEqual([3, 7]);
	});

	it('outside the selection: the caret goes where it was clicked', () => {
		const view = editorWith(doc(p('a <a>word<b> b'), p('next')));
		const t = contextTarget(view.state, 12);
		expect(t.kind === 'text' && [t.selection.from, t.selection.to]).toEqual([12, 12]);
	});

	it('the selection from before the press counts, not the word the browser selected', () => {
		const view = editorWith(doc(p('one two<>')));
		const before = view.state.selection;
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 4)));
		const t = contextTarget(view.state, 2, before);
		expect(t.kind === 'text' && [t.selection.from, t.selection.to]).toEqual([2, 2]);
	});

	it('on a box-selected block: every selected block, boxed', () => {
		const view = editorWith(doc(p('a'), p('b'), p('c<>')));
		selectBlocks(view, [0, 3]);
		expect(contextTarget(view.state, 4)).toEqual({ kind: 'blocks', blocks: [0, 3], boxed: true });
	});

	it('on a block outside the box selection: text there', () => {
		const view = editorWith(doc(p('a'), p('b'), p('c<>')));
		selectBlocks(view, [0]);
		expect(contextTarget(view.state, 7).kind).toBe('text');
	});

	it('on a picture: that block', () => {
		const view = editorWith(doc(p('a<>'), img('https://x.com/a.png'), p('b')));
		expect(contextTarget(view.state, 3)).toEqual({ kind: 'blocks', blocks: [3], boxed: false });
	});

	it('a right-click keeps the box selection (a left press lets it go)', () => {
		const view = editorWith(doc(p('a'), p('b<>')));
		selectBlocks(view, [0]);
		view.dom.firstElementChild!.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }));
		expect(selectedBlocks(view.state)).toEqual([0]);
		view.dom.firstElementChild!.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
		expect(selectedBlocks(view.state)).toEqual([]);
	});
});
