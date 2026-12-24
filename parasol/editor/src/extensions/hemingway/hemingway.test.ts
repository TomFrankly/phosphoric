// Hemingway mode: inert until turned on; then the keys, clicks and deletes it refuses, the caret
// kept at the end, the dimmed blocks (and how rarely they're worked out again), and no undo steps.
import { undoDepth } from 'prosemirror-history';
import { Selection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageEditorExtensions } from '../../presets/page-editor';
import { doc, editorWith, expectDoc, p, press, type } from '../../testing';
import { HEMINGWAY_DEFAULTS, HEMINGWAY_PAGE_ATTR, hemingwayKey, hemingwayOf, setHemingway, type HemingwayOptions } from '.';

// The page preset has Hemingway mode (inert until turned on).
const extensions = pageEditorExtensions;
const on = (view: EditorView, options: Partial<HemingwayOptions> = {}) => setHemingway(view, { ...HEMINGWAY_DEFAULTS, ...options });
// What each block looks like: lit, dimmed (the editor dims every block but the lit one), or neither.
const classes = (view: EditorView) => [...view.dom.children].map((el) => (el.classList.contains('pm-hw-active') ? 'active' : view.dom.classList.contains('pm-hw-dimming') ? 'dim' : '-'));
const builds = (view: EditorView) => hemingwayKey.getState(view.state)!.builds;
const decoOf = (view: EditorView) => hemingwayKey.getState(view.state)!.deco;
const caretTo = (view: EditorView, pos: number) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
const mousedown = (view: EditorView) => {
	const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 });
	view.dom.dispatchEvent(event);
	return event.defaultPrevented;
};
const beforeinput = (view: EditorView, inputType: string) => {
	const event = new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType });
	view.dom.dispatchEvent(event);
	return event.defaultPrevented;
};

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	const root = document.scrollingElement ?? document.documentElement;
	delete (root as unknown as Record<string, unknown>).scrollHeight;
	delete (root as unknown as Record<string, unknown>).clientHeight;
	document.body.innerHTML = '';
});

describe('Hemingway mode', () => {
	it('is off by default and blocks nothing', () => {
		const view = editorWith(doc(p('one'), p('<>two')), { extensions });
		expect(hemingwayOf(view.state)).toBeNull();
		press(view, 'Backspace');
		expectDoc(view, doc(p('one<>two')));
		press(view, 'ArrowLeft');
		expect(mousedown(view)).toBe(false);
		expect(classes(view)).toEqual(['-']);
		expect(view.dom.classList.contains('pm-hw-anchored')).toBe(false);
	});

	it('refuses Backspace, Delete and their combos with backspace off', () => {
		const view = editorWith(doc(p('one'), p('<>two')), { extensions });
		on(view, { backspace: false });
		for (const key of ['Backspace', 'Delete', 'Alt-Backspace', 'Mod-Backspace', 'Alt-Delete']) expect(press(view, key)).toBe(true);
		expect(beforeinput(view, 'deleteContentBackward')).toBe(true);
		expect(beforeinput(view, 'deleteContentForward')).toBe(true);
		expect(beforeinput(view, 'insertText')).toBe(false);
		expectDoc(view, doc(p('one'), p('<>two')));
	});

	it('lets Backspace delete with backspace on', () => {
		const view = editorWith(doc(p('one'), p('<>two')), { extensions });
		on(view);
		press(view, 'Backspace');
		expectDoc(view, doc(p('one<>two')));
	});

	it('with navigation locked, puts the caret at the end, refuses arrows and clicks, and keeps it there', () => {
		const view = editorWith(doc(p('o<>ne'), p('two')), { extensions });
		on(view, { navigation: false });
		expectDoc(view, doc(p('one'), p('two<>')));
		for (const key of ['ArrowLeft', 'ArrowUp', 'Shift-ArrowLeft', 'Shift-ArrowDown', 'Shift-Home']) expect(press(view, key)).toBe(true);
		expect(mousedown(view)).toBe(true);
		caretTo(view, 2);
		expect(view.state.selection.eq(Selection.atEnd(view.state.doc))).toBe(true);
		type(view, '!');
		expectDoc(view, doc(p('one'), p('two!<>')));
	});

	it('with navigation locked, still lets ⌘A select', () => {
		const view = editorWith(doc(p('one'), p('two<>')), { extensions });
		on(view, { navigation: false });
		press(view, 'Mod-a');
		expect(view.state.selection.empty).toBe(false);
	});

	it('dims every top-level block but the caret’s', () => {
		const view = editorWith(doc(p('one'), p('tw<>o'), p('three')), { extensions });
		on(view);
		expect(classes(view)).toEqual(['dim', 'active', 'dim']);
		caretTo(view, 1);
		expect(classes(view)).toEqual(['active', 'dim', 'dim']);
		on(view, { dim: false });
		expect(classes(view)).toEqual(['-', '-', '-']);
	});

	it('dims with one decoration however long the page, and a class on the editor', () => {
		const view = editorWith(doc(...Array.from({ length: 500 }, (_, i) => p(i === 250 ? 'mid<>dle' : `block ${i}`))), { extensions });
		on(view);
		expect(decoOf(view).find()).toHaveLength(1);
		expect(view.dom.classList.contains('pm-hw-dimming')).toBe(true);
		expect(view.dom.children[250].classList.contains('pm-hw-active')).toBe(true);
		press(view, 'Enter');
		expect(decoOf(view).find()).toHaveLength(1);
		expect(view.dom.children[251].classList.contains('pm-hw-active')).toBe(true);
		expect(view.dom.querySelectorAll('.pm-hw-active')).toHaveLength(1);
		on(view, { dim: false });
		expect(view.dom.classList.contains('pm-hw-dimming')).toBe(false);
		expect(view.dom.querySelectorAll('.pm-hw-active')).toHaveLength(0);
	});

	it('works the dimming out again only when the caret changes block or the blocks change', () => {
		const view = editorWith(doc(p('one'), p('tw<>o'), p('three')), { extensions });
		on(view);
		const first = builds(view);
		const set = decoOf(view);
		caretTo(view, 7);
		expect(decoOf(view)).toBe(set);
		type(view, 'abc');
		expect(builds(view)).toBe(first);
		expect(classes(view)).toEqual(['dim', 'active', 'dim']);
		caretTo(view, 1);
		expect(builds(view)).toBe(first + 1);
		press(view, 'Enter');
		expect(builds(view)).toBe(first + 2);
		expect(classes(view)).toEqual(['dim', 'active', 'dim', 'dim']);
	});

	it('pads the page while on, line kept in place or not: 40% of the scroller above, 60% below', () => {
		const view = editorWith(doc(p('one<>')), { extensions });
		on(view);
		expect(view.dom.classList.contains('pm-hw-anchored')).toBe(true);
		expect(view.dom.classList.contains('pm-doc')).toBe(true);
		// The page is the scroller here: the window's height.
		expect(view.dom.style.getPropertyValue('--pm-hw-room')).toBe(`${Math.round(window.innerHeight * 0.4)}px`);
		expect(view.dom.style.getPropertyValue('--pm-hw-room-end')).toBe(`${Math.round(window.innerHeight * 0.6)}px`);
		on(view, { anchor: false });
		expect(view.dom.classList.contains('pm-hw-anchored')).toBe(true);
		setHemingway(view, null);
		expect(view.dom.classList.contains('pm-hw-anchored')).toBe(false);
		expect(view.dom.style.getPropertyValue('--pm-hw-room')).toBe('');
	});

	it('in a page with its own title (data-pm-page), puts the room above the whole page, not between the title and the text', () => {
		const page = document.createElement('div');
		page.setAttribute(HEMINGWAY_PAGE_ATTR, '');
		const title = document.createElement('h1');
		title.textContent = 'Title';
		page.append(title);
		document.body.append(page);
		const view = editorWith(doc(p('one<>')), { extensions });
		page.append(view.dom.parentElement!);
		on(view);
		// The page carries the room (editor-doc.css draws it above the title); the editor keeps no room of its own above.
		expect(page.classList.contains('pm-hw-page')).toBe(true);
		expect(page.style.getPropertyValue('--pm-hw-room')).toBe(`${Math.round(window.innerHeight * 0.4)}px`);
		expect(view.dom.style.getPropertyValue('--pm-hw-room')).toBe('');
		expect(view.dom.classList.contains('pm-hw-anchored')).toBe(true);
		setHemingway(view, null);
		expect(page.classList.contains('pm-hw-page')).toBe(false);
		expect(page.style.getPropertyValue('--pm-hw-room')).toBe('');
	});

	it('sizes the room to its own scroller, not the window, and again when it resizes', () => {
		let observed: ResizeObserverCallback | null = null;
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(cb: ResizeObserverCallback) {
					observed = cb;
				}
				observe() {}
				disconnect() {}
			},
		);
		const pane = document.createElement('div');
		pane.style.overflowY = 'auto';
		let height = 300;
		Object.defineProperty(pane, 'clientHeight', { get: () => height });
		document.body.append(pane);
		const view = editorWith(doc(p('one<>')), { extensions });
		pane.append(view.dom.parentElement!);
		on(view);
		expect(view.dom.style.getPropertyValue('--pm-hw-room')).toBe('120px');
		expect(view.dom.style.getPropertyValue('--pm-hw-room-end')).toBe('180px');
		height = 500;
		observed!([], {} as ResizeObserver);
		expect(view.dom.style.getPropertyValue('--pm-hw-room')).toBe('200px');
		expect(view.dom.style.getPropertyValue('--pm-hw-room-end')).toBe('300px');
	});

	it('with the line not kept in place, brings a block the caret moves to to the anchor, and typing doesn’t scroll', () => {
		const root = document.scrollingElement ?? document.documentElement;
		Object.defineProperty(root, 'scrollHeight', { configurable: true, get: () => 5000 });
		Object.defineProperty(root, 'clientHeight', { configurable: true, get: () => 700 });
		const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 600, bottom: 640, left: 0, right: 0, width: 0, height: 40, x: 0, y: 600, toJSON() {} } as DOMRect);
		vi.stubGlobal('matchMedia', () => ({ matches: false }));
		const scrolls: ScrollToOptions[] = [];
		root.scrollTo = ((o: ScrollToOptions) => scrolls.push(o)) as typeof root.scrollTo;
		const view = editorWith(doc(p('o<>ne'), p('two')), { extensions });
		on(view, { anchor: false });
		scrolls.length = 0;
		type(view, 'abc');
		expect(scrolls).toEqual([]);
		caretTo(view, 10);
		expect(scrolls).toHaveLength(1);
		expect(scrolls[0].behavior).toBe('smooth');
		// The block's middle (620) onto the anchor, 40% down the window.
		expect(scrolls[0].top).toBeCloseTo(620 - window.innerHeight * 0.4);
		rect.mockRestore();
	});

	it('turns off with null, leaving nothing behind', () => {
		const view = editorWith(doc(p('one'), p('two<>')), { extensions });
		on(view, { navigation: false, backspace: false });
		setHemingway(view, null);
		expect(hemingwayOf(view.state)).toBeNull();
		expect(classes(view)).toEqual(['-', '-']);
		expect(view.dom.classList.contains('pm-hw-anchored')).toBe(false);
		expect(mousedown(view)).toBe(false);
		caretTo(view, 6);
		press(view, 'Backspace');
		expectDoc(view, doc(p('one<>two')));
	});

	it('adds no undo step, turning on, changing or off', () => {
		const view = editorWith(doc(p('o<>ne'), p('two')), { extensions });
		type(view, 'x');
		const depth = undoDepth(view.state);
		on(view, { navigation: false });
		on(view, { dim: false });
		setHemingway(view, null);
		expect(undoDepth(view.state)).toBe(depth);
	});
});
