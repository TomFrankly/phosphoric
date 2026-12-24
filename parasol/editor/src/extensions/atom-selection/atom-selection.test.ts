// Atoms inside a text selection take the selection's colour.
import { AllSelection, NodeSelection, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { br, doc, editorWith, mention, p, page } from '../../testing';
import { atomsInSelection, IN_SELECTION_CLASS } from '.';

const marked = (view: ReturnType<typeof editorWith>) => [...view.dom.querySelectorAll(`.${IN_SELECTION_CLASS}`)];

describe('atoms in a text selection', () => {
	it('marks a mention the selection runs across', () => {
		const view = editorWith(doc(p('a<a>b', mention('m1', 'Ann'), 'c<b>d')));
		expect(atomsInSelection(view.state)).toHaveLength(1);
		expect(marked(view)).toHaveLength(1);
		expect(marked(view)[0].classList.contains('pm-mention')).toBe(true);
	});

	it('marks a page block in a selection across blocks', () => {
		const view = editorWith(doc(p('a<a>b'), page('pg1', 'Inside'), p('c<b>d')));
		expect(atomsInSelection(view.state).map((r) => view.state.doc.nodeAt(r.from)?.type.name)).toEqual(['page']);
	});

	it('leaves a mention outside the selection, a hard break, and a caret alone', () => {
		const view = editorWith(doc(p('a<a>b<b>', mention('m1', 'Ann'), 'c', br(), 'd')));
		expect(marked(view)).toHaveLength(0);
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4, 7)));
		expect(atomsInSelection(view.state)).toEqual([]);
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
		expect(marked(view)).toHaveLength(0);
	});

	it('a chip selected alone is a node selection, not in-selection', () => {
		const view = editorWith(doc(p('a', mention('m1', 'Ann'), 'b')));
		view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 2)));
		expect(marked(view)).toHaveLength(0);
	});

	it('select all marks every atom', () => {
		const view = editorWith(doc(p('a', mention('m1', 'Ann'), 'b'), page('pg1', 'Inside'), p(mention('m2', 'Bo'))));
		view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
		expect(atomsInSelection(view.state)).toHaveLength(3);
	});
});
