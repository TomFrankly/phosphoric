/**
 * A real editor in jsdom, driven the way a person drives it: keys go through the view's keydown
 * handling, typing through `handleTextInput` (so input rules fire), pastes through the view's
 * paste event. Then `expectDoc` compares the document and the selection as text (dump.ts).
 *
 *   const view = editorWith(doc(bullet('one<>')))
 *   press(view, 'Enter')
 *   expectDoc(view, doc(bullet('one'), bullet('<>')))
 *
 * Imports only the package's public API, so it keeps working when the files behind it move.
 * When `createEditor` takes `{ extensions }`, pass them in `options.extensions` (or a whole
 * `create` function); today they are handed to `createEditor` unused.
 */
import type { Node as PMNode } from 'prosemirror-model';
import { Selection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { afterEach, expect } from 'vitest';
import { createEditor, type EditorOptions } from '../index';
import type { TaggedDoc } from './builders';
import { dumpDoc, dumpTagged, selectionFromTags } from './dump';

// jsdom lays nothing out: scrollIntoView and the caret code measure text.
const noRects = (): DOMRectList => Object.assign([], { item: (): DOMRect | null => null }) as unknown as DOMRectList;
if (typeof Range !== 'undefined') {
	Range.prototype.getClientRects ??= noRects;
	Range.prototype.getBoundingClientRect ??= () => new DOMRect();
}
if (typeof Element !== 'undefined') Element.prototype.getClientRects ??= noRects;
// Nor hit-tests: ProseMirror's own mousedown asks what's under the pointer.
if (typeof document !== 'undefined') document.elementFromPoint ??= () => null;

export interface HarnessOptions {
	/** Editor extensions, for when `createEditor` takes them (core/create.ts). Passed through today. */
	extensions?: unknown[];
	/** Options for `createEditor` beyond the no-op callbacks. */
	editor?: Partial<EditorOptions>;
	/** Makes the view instead of today's `createEditor` (a preset, a test schema). */
	create?: (mount: HTMLElement, options: EditorOptions & { extensions?: unknown[] }) => EditorView;
}

const views = new Set<EditorView>();

/** Destroys every editor this harness made (runs after each test on its own). */
export function cleanup() {
	for (const view of views) {
		view.dom.parentElement?.remove();
		view.destroy();
	}
	views.clear();
}
afterEach(cleanup);

/** A mounted editor showing the built document, with the selection its markers give. */
export function editorWith(tagged: TaggedDoc, options: HarnessOptions = {}): EditorView {
	const mount = document.createElement('div');
	document.body.append(mount);
	const editorOptions: EditorOptions & { extensions?: unknown[] } = {
		doc: tagged.node as PMNode,
		placeholder: '',
		onchange: () => {},
		onmenus: () => {},
		onslashkey: () => false,
		onerror: () => {},
		...options.editor,
		...(options.extensions ? { extensions: options.extensions } : {}),
	};
	const view = (options.create ?? createEditor)(mount, editorOptions);
	views.add(view);
	const selection = selectionFromTags(tagged);
	// The page on show is the document with ids: the selection is found again in it.
	if (selection) view.dispatch(view.state.tr.setSelection(Selection.fromJSON(view.state.doc, selection.toJSON())));
	return view;
}

const isMac = () => typeof navigator !== 'undefined' && /Mac|iP(hone|[oa]d)/.test(navigator.platform);

/**
 * The keydown a key name stands for: `Enter`, `Shift-Tab`, `Mod-a`, `Mod-Shift-s`, `Alt-Shift-ArrowUp`.
 * `Mod` is Meta where prosemirror-keymap thinks it's on a Mac (by `navigator.platform`, empty in
 * jsdom, so Ctrl there), as a real key would be.
 */
export function keyEvent(name: string): KeyboardEvent {
	const parts = name.split(/-(?!$)/);
	let key = parts.pop()!;
	const init: KeyboardEventInit = { bubbles: true, cancelable: true };
	for (const mod of parts) {
		if (/^mod$/i.test(mod)) isMac() ? (init.metaKey = true) : (init.ctrlKey = true);
		else if (/^(cmd|meta)$/i.test(mod)) init.metaKey = true;
		else if (/^(ctrl|control)$/i.test(mod)) init.ctrlKey = true;
		else if (/^alt$/i.test(mod)) init.altKey = true;
		else if (/^shift$/i.test(mod)) init.shiftKey = true;
		else throw new Error(`Unknown modifier "${mod}" in "${name}"`);
	}
	if (key === 'Space') key = ' ';
	// A browser reports a shifted letter as its capital.
	if (init.shiftKey && /^[a-z]$/.test(key)) key = key.toUpperCase();
	const event = new KeyboardEvent('keydown', { ...init, key });
	// And the key's code, which prosemirror-keymap falls back on with a modifier held (Shift-Mod-z).
	const keyCode = KEY_CODES[key] ?? (/^[a-z0-9]$/i.test(key) ? key.toUpperCase().charCodeAt(0) : 0);
	Object.defineProperty(event, 'keyCode', { value: keyCode });
	return event;
}

const KEY_CODES: Record<string, number> = {
	Backspace: 8, Tab: 9, Enter: 13, Escape: 27, ' ': 32, PageUp: 33, PageDown: 34, End: 35, Home: 36,
	ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46,
	'/': 191, '`': 192, '[': 219, ']': 221, '.': 190, '>': 190, ',': 188, '<': 188, '-': 189, '=': 187,
};

/**
 * Presses a key: a keydown on the editor, through every plugin's keydown handling and then the
 * keymaps, as a real key goes. Returns whether the editor took it (a key nothing handles would do
 * the browser's default, which jsdom doesn't). Pass `times` to press it again.
 */
export function press(view: EditorView, name: string, times = 1): boolean {
	let handled = false;
	for (let i = 0; i < times; i++) {
		const event = keyEvent(name);
		view.dom.dispatchEvent(event);
		handled = event.defaultPrevented;
	}
	return handled;
}

/**
 * Whether the editor's own key handling (plugins and keymaps, `handleKeyDown`) takes the key,
 * running it if so. Unlike `press`, this leaves out ProseMirror's built-in keys, which always
 * take Enter and Escape (so the browser never splits the DOM itself): use it to check a key is
 * left for the app (Mod+Enter on a paragraph).
 */
export function keyTaken(view: EditorView, name: string): boolean {
	return !!view.someProp('handleKeyDown', (f) => f(view, keyEvent(name)));
}

/**
 * Types text one character at a time through `handleTextInput` (input rules, mentions), as the
 * browser's input would; a character nothing takes is inserted as plain typing would.
 */
export function type(view: EditorView, text: string) {
	for (const ch of text) {
		const { from, to } = view.state.selection;
		const deflt = () => view.state.tr.insertText(ch, from, to);
		const taken = view.someProp('handleTextInput', (f) => f(view, from, to, ch, deflt));
		if (!taken) view.dispatch(deflt());
	}
}

/**
 * Types text the way a browser does for a plain key: it edits the DOM text at the caret, and
 * ProseMirror reads the changed block back from the DOM (its DOM observer), with no
 * `handleTextInput` in between. What the schema doesn't model in a block is lost here, as it is
 * in a real browser (text "\n" read back as a space).
 */
export function typeInDom(view: EditorView, text: string) {
	const { from } = view.state.selection;
	const { node, offset } = view.domAtPos(from);
	if (node.nodeType === 3) (node as Text).insertData(offset, text);
	else node.insertBefore(document.createTextNode(text), node.childNodes[offset] ?? null);
	flushDom(view);
}

/** Deletes `count` characters before the caret in the DOM text, as the browser's own Backspace does (ProseMirror leaves it to the browser mid-text). */
export function deleteInDom(view: EditorView, count = 1) {
	const { node, offset } = view.domAtPos(view.state.selection.from);
	if (node.nodeType !== 3 || offset < count) throw new Error('deleteInDom: the caret is not inside a run of text that long');
	(node as Text).deleteData(offset - count, count);
	flushDom(view);
}

/** Has ProseMirror read the DOM's changes now, instead of on its observer's next callback. */
const flushDom = (view: EditorView) => (view as unknown as { domObserver: { flush(): void } }).domObserver.flush();

/**
 * Pastes through the view's own paste event (every plugin's paste handling, then ProseMirror's
 * parse of the HTML or text), with a clipboard holding the given HTML and text, and any other
 * types by name (`{ 'application/x-parasol-blocks+json': … }`).
 */
export function paste(view: EditorView, data: PasteData) {
	const { html, text, ...other } = data;
	const items: Record<string, string> = { 'text/html': html ?? '', 'text/plain': text ?? '', ...(other as Record<string, string>) };
	const clipboardData = {
		getData: (type: string) => items[type] ?? '',
		setData: () => {},
		clearData: () => {},
		types: Object.keys(items).filter((t) => items[t]),
		files: [] as unknown as FileList,
		items: [] as unknown as DataTransferItemList,
	};
	const event = new Event('paste', { bubbles: true, cancelable: true });
	Object.defineProperty(event, 'clipboardData', { value: clipboardData });
	view.dom.dispatchEvent(event);
}

/**
 * One thing a person does: a key name (`'Enter'`, `'Mod-b'`), `{ type: 'text' }`, `{ paste: { html, text } }`,
 * or any function of the view.
 */
export type Step = string | { type: string } | { paste: PasteData } | ((view: EditorView) => void);

/** A clipboard's contents: HTML, text, and other types by name. */
export type PasteData = { html?: string; text?: string; [type: string]: string | undefined };

/** A table row: name, the doc before, the steps, the doc after. Run with `it.each(cases)('%s', check)`. */
export type Case = [name: string, before: TaggedDoc, steps: Step | Step[], after: TaggedDoc];
/** Runs one table row (for `it.each`). */
export const check = (_name: string, before: TaggedDoc, steps: Step | Step[], after: TaggedDoc): void => void expectAfter(before, steps, after);

/** Does the steps, in order. */
export function run(view: EditorView, steps: Step | Step[]) {
	for (const step of Array.isArray(steps) ? steps : [steps]) {
		if (typeof step === 'string') press(view, step);
		else if (typeof step === 'function') step(view);
		else if ('type' in step) type(view, step.type);
		else paste(view, step.paste);
	}
}

/** A table row's check: an editor with `before`, the steps, then the doc (and selection) is `after`. */
export function expectAfter(before: TaggedDoc, steps: Step | Step[], after: TaggedDoc, options?: HarnessOptions): EditorView {
	const view = editorWith(before, options);
	run(view, steps);
	expectDoc(view, after);
	return view;
}

/** Puts the caret (or a selection) somewhere by markers in a built copy of the same document. */
export function select(view: EditorView, tagged: TaggedDoc) {
	const sel = selectionFromTags(tagged);
	if (!sel) throw new Error('select: the built document has no markers');
	view.dispatch(view.state.tr.setSelection(Selection.fromJSON(view.state.doc, sel.toJSON())));
}

/** Puts the caret at a position (for tests that compute one). */
export function caretAt(view: EditorView, pos: number) {
	view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
}

/** The editor's document and selection as text (dump.ts). */
export const dump = (view: EditorView, withSelection = true) => dumpDoc(view.state.doc, withSelection ? view.state.selection : null);

/**
 * The editor holds this document, and this selection if the expected one has markers. Fails with
 * a line-by-line diff of the two dumps; if the dumps agree but the nodes don't (an attribute the
 * dump doesn't show), with both as JSON. Block ids are left out: they're random (ids.test.ts and
 * behaviour/block-ids.test.ts check them).
 */
export function expectDoc(view: EditorView, expected: TaggedDoc) {
	const hasSelection = Object.keys(expected.tags).length > 0;
	expect(dump(view, hasSelection)).toBe(hasSelection ? dumpTagged(expected) : dumpDoc(expected.node));
	if (!view.state.doc.eq(expected.node)) expect(withoutIds(view.state.doc.toJSON())).toEqual(withoutIds(expected.node.toJSON()));
}

/** Saved JSON with every block's `id` attribute taken out (and `attrs` with it, if that was all). */
export function withoutIds<T>(json: T): T {
	if (Array.isArray(json)) return json.map(withoutIds) as T;
	if (typeof json !== 'object' || json === null) return json;
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(json)) {
		if (k === 'attrs' && v && typeof v === 'object') {
			const { id: _id, ...rest } = v as Record<string, unknown>;
			// A block with no colour (the color extension's attribute, unset) compares as one without it.
			if (rest.color === null) delete rest.color;
			// Nor one with no saved attributes the schema lacks.
			if (rest.unread === null) delete rest.unread;
			// Nor one with no blank lines read before it (the paragraph extension's `gap`), or a line break with no line end kept.
			if (rest.gap === null) delete rest.gap;
			if (rest.lineEnd === null) delete rest.lineEnd;
			// Nor does a block at the top (the nest extension's depth, 0) differ from one without it,
			// except a list row, whose depth was always written.
			if (rest.depth === 0 && !('kind' in rest)) delete rest.depth;
			if (Object.keys(rest).length) out[k] = rest;
		} else out[k] = withoutIds(v);
	}
	return out as T;
}
