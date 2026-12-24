// Enter and Backspace from keyboards that send no key. The real Android rows are in
// apps/catalog/tests/editor-ime.spec.ts (a Pixel emulated in Chromium).
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { bullet, doc, editorWith, expectDoc, h1, p, type } from '../../testing';

/** A keydown with this keyCode (229: Android's "some key"), or none, then the edit as a beforeinput. */
function edit(view: EditorView, inputType: string, keyCode: number | null = 229) {
	if (keyCode !== null) {
		const down = new KeyboardEvent('keydown', { key: keyCode === 229 ? 'Unidentified' : inputType, bubbles: true, cancelable: true });
		Object.defineProperty(down, 'keyCode', { value: keyCode });
		view.dom.dispatchEvent(down);
	}
	const event = new InputEvent('beforeinput', { inputType, bubbles: true, cancelable: true });
	view.dom.dispatchEvent(event);
	return event.defaultPrevented;
}

describe('soft keyboard', () => {
	it('Enter with a 229 keydown runs the editor’s Enter: an empty row leaves the list', () => {
		const view = editorWith(doc(bullet('a'), bullet('<>')));
		expect(edit(view, 'insertParagraph')).toBe(true);
		expectDoc(view, doc(bullet('a'), p('<>')));
	});

	it('Enter with no keydown at all does too', () => {
		const view = editorWith(doc(bullet('a<>')));
		expect(edit(view, 'insertParagraph', null)).toBe(true);
		expectDoc(view, doc(bullet('a'), bullet('<>')));
	});

	it('Backspace right after a Markdown shortcut takes it back', () => {
		const view = editorWith(doc(p('<>')));
		type(view, '# ');
		expectDoc(view, doc(h1('<>')));
		edit(view, 'deleteContentBackward');
		expectDoc(view, doc(p('# <>')));
	});

	it('Backspace the keys don’t take is left to the browser (a letter)', () => {
		const view = editorWith(doc(p('ab<>')));
		expect(edit(view, 'deleteContentBackward')).toBe(false);
	});

	it('an edit after a real key is left alone: its keydown went through the keys already', () => {
		const view = editorWith(doc(bullet('a'), bullet('<>')));
		expect(edit(view, 'insertParagraph', 65)).toBe(false);
		expectDoc(view, doc(bullet('a'), bullet('<>')));
	});

	it('never during a composition', () => {
		const view = editorWith(doc(bullet('a'), bullet('<>')));
		(view as unknown as { input: { composing: boolean } }).input.composing = true;
		expect(edit(view, 'insertParagraph')).toBe(false);
		(view as unknown as { input: { composing: boolean } }).input.composing = false;
	});
});
