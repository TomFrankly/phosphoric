/**
 * The grip while typing: it stays beside the caret's block without measuring anything on
 * each keystroke (a layout read in the middle of the keystroke), and moves when the caret's block
 * does (Enter, an edit above it).
 */
import { TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { docFrom } from '../../presets/page';
import { bullet, doc, editorWith, p, press, type TaggedDoc } from '../../testing';

/** An editor over a page read from JSON (its blocks have ids, as an app's do), the caret at the end of the second block. */
function opened(built: TaggedDoc) {
	const view = editorWith({ node: docFrom((built.node as PMNode).toJSON()), tags: {} }, { editor: { blockMenu: { onmenu: () => {} } } });
	const second = view.state.doc.child(0).nodeSize + view.state.doc.child(1).nodeSize - 1;
	view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, second)));
	view.focus();
	view.dispatch(view.state.tr);
	return view;
}

const grip = (view: { dom: HTMLElement }) => view.dom.parentElement!.querySelector<HTMLButtonElement>('.pm-grip')!;

describe('the grip while typing', () => {
	afterEach(() => vi.restoreAllMocks());

	it('stays beside the caret’s block without measuring it on each keystroke', () => {
		const view = opened(doc(p('one'), p('two'), p('three')));
		expect(view.hasFocus()).toBe(true);
		expect(grip(view).hidden).toBe(false);
		const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
		for (const ch of 'abc') view.dispatch(view.state.tr.insertText(ch));
		expect(measure).not.toHaveBeenCalled();
		// A caret moved within the block: still beside it.
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.selection.from - 2)));
		expect(measure).not.toHaveBeenCalled();
		expect(grip(view).hidden).toBe(false);
	});

	it('is placed again when its block moves or another block takes the caret', () => {
		const view = opened(doc(p('one'), p('two'), p('three')));
		const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
		// An edit above the block (its top may move).
		view.dispatch(view.state.tr.insertText('x', 1));
		expect(measure).toHaveBeenCalled();
		measure.mockClear();
		// Enter: the caret's block is a new one.
		view.dispatch(view.state.tr.split(view.state.selection.from));
		expect(measure).toHaveBeenCalled();
		expect(grip(view).hidden).toBe(false);
	});

	it('is placed after the gaps are drawn: Tab moves a block by its new gap before the grip measures it', () => {
		// A paragraph after a list row: Tab nests it under the row, and nested under a row it sits
		// closer (`pm-after-row`), so the grip has to measure it with that class on.
		const view = opened(doc(bullet('row'), p('text')));
		const seen: boolean[] = [];
		const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
			if (this.parentElement === view.dom && this.textContent === 'text') seen.push(this.classList.contains('pm-after-row'));
			return new DOMRect(0, 0, 100, 20);
		});
		expect(press(view, 'Tab')).toBe(true);
		expect(view.dom.children[1].classList.contains('pm-nested')).toBe(true);
		expect(seen.length).toBeGreaterThan(0);
		expect(seen.every(Boolean)).toBe(true);
		// And back out: the class is off before the grip measures again.
		seen.length = 0;
		expect(press(view, 'Shift-Tab')).toBe(true);
		expect(seen.length).toBeGreaterThan(0);
		expect(seen.some(Boolean)).toBe(false);
		measure.mockRestore();
	});
});
