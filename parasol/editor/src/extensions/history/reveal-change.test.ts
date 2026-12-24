// `revealingChange` (history/index.ts): an undo that dispatches its own way (y-prosemirror's, which
// rebuilds the page and asks to scroll to whatever selection it puts back) has that scroll dropped
// and the caret taken to the change it made, so the page never goes to another change's place.
import { TextSelection, type Command } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { doc, editorWith, p } from '../../testing';
import { withoutScrolling } from '../scroll';
import { revealingChange } from '.';

/** A stand-in for y-prosemirror's undo: changes the first paragraph and puts the caret back in the last one. */
const ownWay =
	(caretIn: 'first' | 'last', scrolls: boolean[]): Command =>
	(_state, _dispatch, view) => {
		const v = view!;
		const tr = v.state.tr.insertText('!', 1);
		const at = caretIn === 'first' ? 2 : tr.doc.content.size - 1;
		tr.setSelection(TextSelection.create(tr.doc, at)).scrollIntoView();
		v.dispatch(tr);
		scrolls.push(!!v.someProp('handleScrollToSelection', (f) => f(v)));
		return true;
	};

/** Four paragraphs, their block ids given out already (the first change would add them). */
function page() {
	const view = editorWith(doc(p('one<>'), p('two'), p('three'), p('four')));
	view.dispatch(view.state.tr.insertText('x', 1));
	view.dispatch(view.state.tr.delete(1, 2));
	return view;
}
const caret = (view: EditorView) => view.state.selection.head;

describe('revealingChange', () => {
	it('takes the caret to the change when the selection put back is elsewhere', () => {
		const view = page();
		const scrolls: boolean[] = [];
		expect(revealingChange(ownWay('last', scrolls))(view.state, view.dispatch, view)).toBe(true);
		expect(view.state.doc.firstChild!.textContent).toBe('!one');
		// The change is the "!" at 1..2: the caret goes to its end, not to the last paragraph.
		expect(caret(view)).toBe(2);
		// The command's own scroll was taken by the scroll extension while it ran.
		expect(scrolls).toEqual([true]);
	});

	it('leaves a caret that is already at the change', () => {
		const view = page();
		revealingChange(ownWay('first', []))(view.state, view.dispatch, view);
		expect(caret(view)).toBe(2);
	});

	it('only asks when there is no view to scroll', () => {
		const view = page();
		const before = view.state.doc;
		expect(revealingChange(() => true)(view.state)).toBe(true);
		expect(view.state.doc).toBe(before);
	});

	it('withoutScrolling holds the scroll extension only while it runs', () => {
		const view = page();
		expect(withoutScrolling(view, () => view.someProp('handleScrollToSelection', (f) => f(view)))).toBe(true);
	});
});
