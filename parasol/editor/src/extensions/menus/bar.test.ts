// The format bar's state: when it shows (200ms after the selection settles, never while
// the mouse is down, held after a selection made by code) and which marks it shows as on (only
// those all of the selection has). The browser half is apps/catalog/tests/editor-bar.spec.ts.
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { doc, editorWith, em, p, select, strong, type TaggedDoc } from '../../testing';
import { BAR_DELAY, showFormatBar, suppressFormatBar, type BarState, type MenuState } from '.';

let last: BarState | null = null;
function barEditor(tagged: TaggedDoc): EditorView {
	last = null;
	const view = editorWith(tagged, { editor: { onmenus: (s: MenuState) => (last = s.bar) } });
	view.focus();
	return view;
}
const selectRange = (view: EditorView, from: number, to: number) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'Date'] }));
afterEach(() => vi.useRealTimers());

describe('when the format bar shows', () => {
	it('200ms after a selection, not before', () => {
		const view = barEditor(doc(p('one two')));
		selectRange(view, 1, 4);
		expect(last).toBeNull();
		vi.advanceTimersByTime(BAR_DELAY - 1);
		expect(last).toBeNull();
		vi.advanceTimersByTime(1);
		expect(last).not.toBeNull();
	});

	it('each change of the selection starts the wait again (Shift+arrows)', () => {
		const view = barEditor(doc(p('one two')));
		selectRange(view, 1, 2);
		vi.advanceTimersByTime(150);
		selectRange(view, 1, 3);
		vi.advanceTimersByTime(150);
		expect(last).toBeNull();
		vi.advanceTimersByTime(50);
		expect(last).not.toBeNull();
	});

	it('once shown, it follows the selection at once, and goes at once when there’s nothing to format', () => {
		const view = barEditor(doc(p('one two')));
		selectRange(view, 1, 4);
		vi.advanceTimersByTime(BAR_DELAY);
		selectRange(view, 1, 8);
		expect(last).not.toBeNull();
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
		expect(last).toBeNull();
	});

	it('not while the mouse is down; 200ms after it comes up', () => {
		const view = barEditor(doc(p('one two')));
		view.dom.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
		selectRange(view, 1, 4);
		vi.advanceTimersByTime(1000);
		expect(last).toBeNull();
		document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
		vi.advanceTimersByTime(16);
		expect(last).toBeNull();
		vi.advanceTimersByTime(BAR_DELAY);
		expect(last).not.toBeNull();
	});

	it('a press in the text hides a bar that was showing', () => {
		const view = barEditor(doc(p('one two')));
		selectRange(view, 1, 4);
		vi.advanceTimersByTime(BAR_DELAY);
		view.dom.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
		expect(last).toBeNull();
	});

	it('after a selection made by code, held for the time given and then until the selection moves', () => {
		const view = barEditor(doc(p('one two')));
		selectRange(view, 1, 4);
		suppressFormatBar(view, 500);
		vi.advanceTimersByTime(1000);
		expect(last).toBeNull();
		// Something else reports (a scroll): still the same selection, still held.
		view.dispatch(view.state.tr.setMeta('remeasure', true));
		vi.advanceTimersByTime(1000);
		expect(last).toBeNull();
		selectRange(view, 1, 5);
		vi.advanceTimersByTime(BAR_DELAY);
		expect(last).not.toBeNull();
	});

	it('within the time given, a change made by code doesn’t show it either', () => {
		const view = barEditor(doc(p('one two')));
		suppressFormatBar(view, 500);
		selectRange(view, 1, 4);
		vi.advanceTimersByTime(BAR_DELAY);
		expect(last).toBeNull();
	});

	it('showFormatBar shows it at once, without the wait or a suppression (⌘K’s link field)', () => {
		const view = barEditor(doc(p('one two')));
		suppressFormatBar(view, 500);
		selectRange(view, 1, 4);
		expect(last).toBeNull();
		showFormatBar(view);
		expect(last).not.toBeNull();
		// And it stays with the selection after.
		selectRange(view, 1, 8);
		expect(last).not.toBeNull();
	});
});

describe('which marks the bar shows as on', () => {
	const shown = (tagged: TaggedDoc) => {
		const view = barEditor(tagged);
		select(view, tagged);
		vi.advanceTimersByTime(BAR_DELAY);
		return last!.active;
	};

	it('bold when all of the selection is bold', () => {
		expect(shown(doc(p('<a>', strong('ab'), '<b>'))).strong).toBe(true);
	});

	it('not bold when only part of it is: pressing Bold makes it all bold', () => {
		expect(shown(doc(p('<a>a', strong('b'), 'c<b>'))).strong).toBe(false);
		expect(shown(doc(p('<a>', strong('a')), p('b<b>'))).strong).toBe(false);
	});

	it('spaces at the edges don’t count, as for the toggle', () => {
		expect(shown(doc(p('<a> ', em('ab'), ' <b>'))).em).toBe(true);
	});
});

describe('the format bar’s cost', () => {
	it('is measured only once it shows', () => {
		const view = barEditor(doc(p('one two')));
		const measured = vi.spyOn(view, 'coordsAtPos');
		selectRange(view, 1, 2);
		selectRange(view, 1, 3);
		expect(measured).not.toHaveBeenCalled();
		vi.advanceTimersByTime(BAR_DELAY);
		expect(last).not.toBeNull();
		expect(measured).toHaveBeenCalled();
	});

	it('stays the same bar while it would draw the same', () => {
		const view = barEditor(doc(p('one two')));
		selectRange(view, 1, 4);
		vi.advanceTimersByTime(BAR_DELAY);
		const shown = last;
		view.dispatch(view.state.tr.setMeta('remeasure', true));
		expect(last).toBe(shown);
		view.dispatch(view.state.tr.addMark(1, 4, view.state.schema.marks.strong.create()));
		expect(last).not.toBe(shown);
		expect(last?.active.strong).toBe(true);
	});
});
