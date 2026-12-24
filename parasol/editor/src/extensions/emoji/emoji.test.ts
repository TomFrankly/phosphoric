/**
 * The emoji picker on `:`: when it opens (after a
 * space or at a line's start, never mid-word), Escape, the pick as one undo step; and the list in a
 * real PageEditor with an app's own search (no network in tests).
 */
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { TextSelection } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pageEditorExtensions } from '../../presets/page-editor'
import { doc, editorWith, inlineCode, keyEvent, p, press, type } from '../../testing'
import PageEditor from '../../ui/PageEditor.svelte'
import type { PageEditorHandle } from '../../ui/history.svelte'
import { kitEmoji, type EmojiSearch } from '../../ui/emoji-ui'
import { dismissEmoji, emoji, emojiOpen, emojiQuery, insertEmoji, EMOJI_TRIGGER } from '.'

const extensions = [...pageEditorExtensions, emoji];
const opened = (v: EditorView) => emojiOpen(v.state)?.query ?? null;

describe('when the list opens', () => {
	it('after a space, a non-breaking space or at the start of a line', () => {
		for (const text of [':', 'Hi :', 'Hi :', 'Hi :tada', 'Hi :thumbs up']) expect(EMOJI_TRIGGER.test(text), text).toBe(true);
	});

	it('never mid-word: times, addresses and labels stay text', () => {
		for (const text of ['10:30', 'https://example.com', 'Note:', 'a:b']) expect(EMOJI_TRIGGER.test(text), text).toBe(false);
	});

	it('follows what is typed, and closes on a space after the colon or two in a row', () => {
		const v = editorWith(doc(p('Hi <>')), { extensions });
		type(v, ':');
		expect(opened(v)).toBe('');
		type(v, 'ta');
		expect(opened(v)).toBe('ta');
		type(v, '  ');
		expect(opened(v)).toBe(null);
		const w = editorWith(doc(p('a <>')), { extensions });
		type(w, ': b');
		expect(opened(w)).toBe(null);
	});

	it('not in code', () => {
		const v = editorWith(doc(p(inlineCode('x <>y'))), { extensions });
		type(v, ':sm');
		expect(opened(v)).toBe(null);
		expect(emojiQuery(v.state)).toBe(null);
	});

	it('a dismissed list stays closed until another colon', () => {
		const v = editorWith(doc(p('<>')), { extensions });
		type(v, ':sm');
		dismissEmoji(v);
		expect(opened(v)).toBe(null);
		type(v, 'il');
		expect(opened(v)).toBe(null);
		type(v, ' :');
		expect(opened(v)).toBe('');
	});
});

describe('picking', () => {
	it('puts the emoji in place of :query, one undo step with the typed colon', () => {
		const v = editorWith(doc(p('Party <>')), { extensions });
		type(v, ':tada');
		insertEmoji(v, emojiOpen(v.state)!, '🎉');
		expect(v.state.doc.textContent).toBe('Party 🎉');
		expect(opened(v)).toBe(null);
		press(v, 'Mod-z');
		expect(v.state.doc.textContent).toBe('Party ');
	});
});

describe('the kit’s emoji', () => {
	it('come from the kit’s own list, with no request', async () => {
		const asked = vi.spyOn(globalThis, 'fetch');
		const hits = await kitEmoji('rocket', new AbortController().signal);
		expect(hits[0]).toEqual({ emoji: '🚀', label: 'Rocket' });
		expect(asked).not.toHaveBeenCalled();
		asked.mockRestore();
	});
});

describe('the list in PageEditor', () => {
	afterEach(cleanup);
	const search = (q: string) => [
		{ emoji: '🎉', label: 'Party popper' },
		{ emoji: '😄', label: 'Smile' },
	].filter((e) => e.label.toLowerCase().includes(q.toLowerCase()));

	async function editor(on: boolean | EmojiSearch = search) {
		let handle: PageEditorHandle | undefined;
		render(PageEditor, { props: { doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi ' }] }] }, onchange: () => {}, emoji: on, onready: (h: PageEditorHandle) => (handle = h) } });
		await tick();
		const view = handle!.view;
		view.focus();
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)));
		return view;
	}
	const rows = () => [...document.querySelectorAll('[data-testid=emoji-row]')].map((r) => r.textContent!.trim());
	const key = (view: EditorView, name: string) => view.dom.dispatchEvent(keyEvent(name));

	it('shows the matches, moves with the arrows and picks with Enter', async () => {
		const view = await editor();
		type(view, ':');
		await tick();
		await tick();
		expect(rows()).toEqual(['🎉 Party popper', '😄 Smile']);
		type(view, 'sm');
		await tick();
		await tick();
		expect(rows()).toEqual(['😄 Smile']);
		key(view, 'Enter');
		expect(view.state.doc.textContent).toBe('Hi 😄');
		await tick();
		expect(rows()).toEqual([]);
	});

	it('Escape closes it and the text stays', async () => {
		const view = await editor();
		type(view, ':pa');
		await tick();
		await tick();
		expect(rows().length).toBe(1);
		key(view, 'Escape');
		await tick();
		expect(rows()).toEqual([]);
		expect(view.state.doc.textContent).toBe('Hi :pa');
	});

	it('without the option, a colon opens nothing', async () => {
		const view = await editor(false);
		type(view, ':pa');
		await tick();
		expect(document.querySelector('[data-testid=emoji-menu]')).toBe(null);
		expect(emojiOpen(view.state)).toBe(null);
	});
});
