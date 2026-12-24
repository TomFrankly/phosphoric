/** reloadDoc: an edit made elsewhere comes in around the caret (core/reload.ts). */
import { TextSelection } from 'prosemirror-state';
import { Fragment } from 'prosemirror-model';
import { describe, expect, it, vi } from 'vitest';
import { doc, editorWith, p, type as typeText } from '../testing';
import { undo } from '../extensions/history';
import { normalizeDoc } from '../model/normalize';
import { readPage } from '../presets/page';
import { randomPage, Rng } from '../testing/arbitrary';
import { cleanup } from '../testing/editor';
import { reloadDoc, sameBlock } from './reload';

const blocks = (...texts: string[]) => doc(...texts.map((t) => p(t))).node;
// jsdom plays nothing.
HTMLMediaElement.prototype.pause = () => {};
HTMLMediaElement.prototype.load = () => {};

const shown = (view: ReturnType<typeof editorWith>) => view.state.doc.textBetween(0, view.state.doc.content.size, '|');
/** The document with every block's id set, as the editor has it after a change. */
const withIds = (view: ReturnType<typeof editorWith>) => {
	typeText(view, '!');
	return view.state.doc;
};

describe('reloadDoc', () => {
	it('changes nothing for a document that differs only by block ids', () => {
		const view = editorWith(doc(p('one'), p('two<>')));
		const had = withIds(view);
		expect(had.child(0).attrs.id).toBeTruthy();
		expect(sameBlock(had, blocks('one', 'two!'))).toBe(true);
		expect(reloadDoc(view, blocks('one', 'two!'))).toBe(false);
		expect(view.state.doc).toBe(had);
	});

	it('keeps the caret in its text when blocks above it change, and the untouched blocks as they were', () => {
		const view = editorWith(doc(p('one'), p('two'), p('three<>'), p('four')));
		const had = withIds(view);
		const caret = view.state.selection.head;
		expect(reloadDoc(view, blocks('ONE and more', 'new', 'two', 'three!', 'four'))).toBe(true);
		expect(view.state.doc.textBetween(0, view.state.doc.content.size, '|')).toBe('ONE and more|new|two|three!|four');
		// Still at the end of "three!", which moved down by what was added above it.
		const { $head } = view.state.selection;
		expect($head.parent.textContent).toBe('three!');
		expect($head.parentOffset).toBe(6);
		expect(view.state.selection.head).toBeGreaterThan(caret);
		// The blocks that say the same are the same nodes, ids and all.
		expect(view.state.doc.child(3)).toBe(had.child(2));
		expect(view.state.doc.child(4)).toBe(had.child(3));
	});

	it('keeps a selection above the change where it was', () => {
		const view = editorWith(doc(p('one'), p('two'), p('three')));
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2, 4)));
		reloadDoc(view, blocks('one', 'two', 'three', 'four'));
		expect([view.state.selection.from, view.state.selection.to]).toEqual([2, 4]);
	});

	it('leaves the caret in the changed block when that block is the one that changed', () => {
		const view = editorWith(doc(p('one'), p('two<>'), p('three')));
		reloadDoc(view, blocks('one', 'two and a half', 'three'));
		expect(view.state.selection.$head.parent.textContent).toBe('two and a half');
	});

	it('keeps undo for what was typed here, and only for that', () => {
		const view = editorWith(doc(p('one<>'), p('two')));
		typeText(view, '!');
		reloadDoc(view, blocks('one!', 'two, from elsewhere', 'three'));
		undo(view.state, view.dispatch);
		expect(shown(view)).toBe('one|two, from elsewhere|three');
		undo(view.state, view.dispatch);
		expect(shown(view)).toBe('one|two, from elsewhere|three');
	});

	it('changes only the words that differ in a block, so a selection beside them stays', () => {
		const view = editorWith(doc(p('one two <a>three<b>')));
		reloadDoc(view, blocks('one and a half two three'));
		const { from, to } = view.state.selection;
		expect(view.state.doc.textBetween(from, to)).toBe('three');
	});

	it('says nothing to onchange', () => {
		const onchange = vi.fn();
		const view = editorWith(doc(p('one')), { editor: { onchange } });
		expect(reloadDoc(view, blocks('two'))).toBe(true);
		expect(onchange).not.toHaveBeenCalled();
	});

	it('makes any page out of any other', () => {
		for (let seed = 0; seed < 300; seed++) {
			const was = readPage(randomPage(new Rng(seed))).doc;
			const now = readPage(randomPage(new Rng(seed + 5000))).doc;
			// Two unlike pages, then a page and the same one with blocks of the other between.
			const mixed = was.copy(Fragment.from([...was.children.slice(1), ...now.children.slice(0, 2), ...was.children.slice(0, 1)]));
			for (const next of [now, mixed]) {
				const view = editorWith({ node: was, tags: {} } as never);
				const target = normalizeDoc(next);
				reloadDoc(view, target);
				view.state.doc.check();
				if (!sameBlock(view.state.doc, target)) throw new Error(`seed ${seed}\n${view.state.doc}\n${target}`);
				cleanup();
			}
		}
	}, 60_000);
});
