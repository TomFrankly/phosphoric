/**
 * Reads the browser's caret before a key or a clipboard event acts on it.
 *
 * ProseMirror learns where a click put the caret from `selectionchange`, which Chrome sends as a
 * task of its own, and input tasks go first: a key pressed right after a click (End, Enter) can
 * reach the keymaps while the state still holds the caret from before the click. ProseMirror's own
 * keydown only flushes changes it already knows are pending, so this reads the DOM selection
 * first. Same for copy, cut and paste, which read the selection without flushing at all, and for a word
 * composed or text put in with no key before it (dictation, an on-screen keyboard). It must
 * come before every other plugin with these events.
 *
 * Except when the browser has thrown the selection away. A selected picture, divider or
 * page block is a DOM range around an uneditable element; when the block on its other side is
 * uneditable too (two pictures, two page blocks), Chrome has no caret position for the range's
 * ends and, on the next key (down and up), resets it to the page's first position. Read, that sent ↓ from the
 * middle picture to the top of the page. So with a block selected, a caret at the page's start
 * that no press put there (the block was selected since the last press) is the browser's reset: the DOM selection goes back to the block's
 * range (the one ProseMirror still holds as its own, so its later `selectionchange` changes
 * nothing) and the key acts on the selected block. ProseMirror does the same for the reset that
 * comes with focus (its DOMObserver.flush).
 *
 * About one time in a hundred Chrome tells of the reset before the key, and ProseMirror took it for the caret. So
 * `selectionchange` is heard here first too. A key the browser moves the caret with itself (⌘↑, Home) is no
 * reset: the block was selected when that key was pressed, and what it did is left to ProseMirror.
 */
import { NodeSelection, Plugin, Selection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Extension } from '../../core/extension';

/**
 * The DOM selection is the browser's reset of a selected block's range, not where the person put
 * it. `pressed` is the selection when the last press began: while it's still the state's, the
 * press may have put a caret the state hasn't read yet, which this leaves to the read.
 */
function resetByBrowser(view: EditorView, pressed: Selection | undefined): boolean {
	const sel = view.state.selection;
	if (!(sel instanceof NodeSelection) || !sel.node.isBlock || sel === pressed) return false;
	const dom = view.dom.ownerDocument.getSelection();
	if (!dom || !dom.isCollapsed || !dom.anchorNode || !view.dom.contains(dom.anchorNode)) return false;
	const start = Selection.atStart(view.state.doc);
	// The selected block is the page's first: its start is where it is anyway.
	if (sel.from <= start.from) return false;
	try {
		return view.posAtDOM(dom.anchorNode, dom.anchorOffset) <= start.from;
	} catch {
		return false;
	}
}

/** Puts the DOM selection back around the selected block, where ProseMirror last put it. */
function restore(view: EditorView) {
	const { from, to } = view.state.selection;
	const anchor = view.domAtPos(from);
	const head = view.domAtPos(to);
	view.dom.ownerDocument.getSelection()?.setBaseAndExtent(anchor.node, anchor.offset, head.node, head.offset);
}

export function caretFirstPlugin(): Plugin {
	// The view's DOM observer is internal to ProseMirror: `flush` reads pending mutations and the
	// DOM selection into the state, as it does on `selectionchange`.
	type Observer = { forceFlush(): void; flush(): void };
	// Each view's selection when its last press began (a plugin may serve more than one view).
	const atPress = new WeakMap<EditorView, Selection>();
	const pressed = (view: EditorView) => (atPress.set(view, view.state.selection), false);
	// Its selection when the last key was pressed, and the one put back since: once a key, so a browser that
	// throws it away at once isn't fought.
	const atKey = new WeakMap<EditorView, Selection>();
	const putBack = new WeakMap<EditorView, Selection>();
	const keydown = (view: EditorView) => {
		atKey.set(view, view.state.selection);
		putBack.delete(view);
		return read(view);
	};
	const changed = (view: EditorView) => {
		const sel = view.state.selection;
		if (sel === atKey.get(view) || sel === putBack.get(view) || view.composing || !view.hasFocus()) return;
		if (!resetByBrowser(view, atPress.get(view))) return;
		putBack.set(view, sel);
		restore(view);
	};
	const read = (view: EditorView) => {
		const observer = (view as unknown as { domObserver?: Observer }).domObserver;
		if (!observer || view.composing) return false;
		if (resetByBrowser(view, atPress.get(view))) return (restore(view), false);
		observer.forceFlush();
		observer.flush();
		return false;
	};
	// Chrome resets the range again as the key comes up; put it back before `selectionchange` reads it.
	const keyup = (view: EditorView) => (resetByBrowser(view, atPress.get(view)) && restore(view), false);
	return new Plugin({
		view(view) {
			const doc = view.dom.ownerDocument;
			const heard = () => changed(view);
			// In the capture phase, so before ProseMirror's own listener, which is on the document too.
			doc.addEventListener('selectionchange', heard, true);
			return { destroy: () => doc.removeEventListener('selectionchange', heard, true) };
		},
		props: { handleDOMEvents: { keydown, keyup, compositionstart: read, beforeinput: read, copy: read, cut: read, paste: read, mousedown: pressed, touchstart: pressed } },
	});
}

export const caretFirst: Extension = {
	name: 'caret-first',
	// 1000: must see keys and clipboard events before every other plugin.
	plugins: () => [{ plugin: caretFirstPlugin(), priority: 1000 }],
};
