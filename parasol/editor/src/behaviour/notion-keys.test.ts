// Notion's keys that the other behaviour files don't cover: ⌘⌥9 turns the line into a
// page, ⌘Enter opens a selected page block, ⌘K opens the format bar's link field, Home and End go
// to the block's edges on a Mac, and the block menu's Turn into rows name the ⌘⌥ digit keys.
import { NodeSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pagesService, Tree, type TreeNode } from '@parasolui/tree';
import { code, doc, editorWith, h1, keyEvent, link, p, page, press, strong } from '../testing';
import { TURN_INTO } from '../extensions/block-commands';
import { TURN_KEYS } from '../extensions/block-select';
import { keyLabel } from '../ui/keys';

function pagesSetup() {
	const tree = new Tree<TreeNode>([
		{ id: 'home', parent: null, order: 'V', kind: 'page', title: 'Home' },
		{ id: 'starry', parent: 'home', order: 'V', kind: 'page', title: 'Starry Night' },
	]);
	const open = vi.fn();
	const pages = pagesService(tree, { open });
	const kids = () => tree.children('home').map((n) => ({ id: n.id, title: n.title }));
	const editor = (body: Parameters<typeof editorWith>[0]) => editorWith(body, { editor: { page: 'home', services: { pages } } });
	return { open, kids, editor };
}
const flush = () => new Promise((r) => setTimeout(r));
const blockNames = (v: EditorView) => v.state.doc.content.content.map((n) => n.type.name);

/** The keydown a Mac sends for ⌘⌥ and a digit: the key is the character ⌥ makes (⌥9 is ª), the code the digit's. */
function macDigit(digit: string): KeyboardEvent {
	const event = keyEvent(`Mod-Alt-${digit}`);
	const typed = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: { '9': 'ª', '1': '¡' }[digit] ?? digit, metaKey: event.metaKey, ctrlKey: event.ctrlKey, altKey: true });
	Object.defineProperty(typed, 'keyCode', { value: 48 + Number(digit) });
	return typed;
}

describe('⌘⌥9: the line as a page', () => {
	it('turns the caret’s line into a page titled with its text, selected and not opened', async () => {
		const { editor, kids, open } = pagesSetup();
		const v = editor(doc(page('starry', 'Starry Night'), p('Sunflowers <>notes'), p('after')));
		expect(press(v, 'Mod-Alt-9')).toBe(true);
		expect(blockNames(v)).toEqual(['page', 'page', 'paragraph']);
		const made = v.state.doc.child(1);
		expect(made.attrs.title).toBe('Sunflowers notes');
		// In the tree after the page block above it.
		expect(kids()).toEqual([{ id: 'starry', title: 'Starry Night' }, { id: made.attrs.page, title: 'Sunflowers notes' }]);
		expect(v.state.selection).toBeInstanceOf(NodeSelection);
		expect((v.state.selection as NodeSelection).node).toBe(made);
		await flush();
		expect(open).not.toHaveBeenCalled();
	});

	it('works on a heading, and from the key a Mac sends (⌥9 types ª)', () => {
		const { editor, kids } = pagesSetup();
		const v = editor(doc(h1('Irises<>')));
		const event = macDigit('9');
		v.dom.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(true);
		expect(blockNames(v)).toEqual(['page']);
		// No page block above it, so it goes first among the page's children.
		expect(kids().map((k) => k.title)).toEqual(['Irises', 'Starry Night']);
	});

	it('on an empty line makes a new page and opens it, as /page', async () => {
		const { editor, kids, open } = pagesSetup();
		const v = editor(doc(p('<>')));
		press(v, 'Mod-Alt-9');
		expect(blockNames(v)[0]).toBe('page');
		expect(kids()).toHaveLength(2);
		await flush();
		expect(open).toHaveBeenCalledWith(kids()[0].id === 'starry' ? kids()[1].id : kids()[0].id);
	});

	it('leaves code alone, and does nothing in an editor without pages', () => {
		const { editor } = pagesSetup();
		const v = editor(doc(code('let x<>')));
		expect(press(v, 'Mod-Alt-9')).toBe(false);
		expect(blockNames(v)).toEqual(['code_block']);
		const plain = editorWith(doc(p('text<>')));
		expect(press(plain, 'Mod-Alt-9')).toBe(false);
		expect(blockNames(plain)).toEqual(['paragraph']);
	});
});

describe('⌘Enter on a selected page block', () => {
	it('opens its page, as Enter does', async () => {
		const { editor, open } = pagesSetup();
		const v = editor(doc('<node>', page('starry', 'Starry Night'), p('x')));
		expect(press(v, 'Mod-Enter')).toBe(true);
		await flush();
		expect(open).toHaveBeenCalledWith('starry');
	});
});

describe('⌘K: the link field', () => {
	const linkEditor = (body: Parameters<typeof editorWith>[0]) => {
		const onlinkfield = vi.fn();
		return { onlinkfield, v: editorWith(body, { editor: { onlinkfield } }) };
	};

	it('over selected text, asks the host to open its link field', () => {
		const { v, onlinkfield } = linkEditor(doc(p('<a>Starry Night<b> card')));
		expect(press(v, 'Mod-k')).toBe(true);
		expect(onlinkfield).toHaveBeenCalledWith(v);
	});

	it('with the caret in a link, too (to change it)', () => {
		const { v, onlinkfield } = linkEditor(doc(p('see ', link('https://www.metmuseum.org', 'Met<>Museum'))));
		expect(press(v, 'Mod-k')).toBe(true);
		expect(onlinkfield).toHaveBeenCalledOnce();
	});

	it('a bare caret, a selection of spaces or code: not taken, so the app’s ⌘K gets it', () => {
		const caret = linkEditor(doc(p('Star<>ry Night')));
		expect(press(caret.v, 'Mod-k')).toBe(false);
		const spaces = linkEditor(doc(p('a<a>  <b>b')));
		expect(press(spaces.v, 'Mod-k')).toBe(false);
		const inCode = linkEditor(doc(code('<a>let<b> x')));
		expect(press(inCode.v, 'Mod-k')).toBe(false);
		expect(caret.onlinkfield).not.toHaveBeenCalled();
	});

	it('stops the key when it takes it, so an app’s window ⌘K (a command palette) doesn’t open too', () => {
		const heard = vi.fn();
		window.addEventListener('keydown', heard);
		try {
			const taken = linkEditor(doc(p('<a>Starry Night<b> card')));
			press(taken.v, 'Mod-k');
			expect(heard).not.toHaveBeenCalled();
			const left = linkEditor(doc(p('Star<>ry Night')));
			press(left.v, 'Mod-k');
			expect(heard).toHaveBeenCalledOnce();
		} finally {
			window.removeEventListener('keydown', heard);
		}
	});

	it('without a host link field, not taken', () => {
		const v = editorWith(doc(p('<a>Starry Night<b>', strong(' card'))));
		expect(press(v, 'Mod-k')).toBe(false);
	});
});

describe('Home and End on a Mac', () => {
	afterEach(() => vi.restoreAllMocks());
	const onMac = () => vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
	const caret = (v: EditorView) => [v.state.selection.anchor, v.state.selection.head];

	it('go to the start and end of the caret’s block; with Shift the selection grows to it', () => {
		onMac();
		const v = editorWith(doc(p('one'), p('Olym<>pia')));
		// The second block's text runs from 6 to 13.
		expect(press(v, 'End')).toBe(true);
		expect(caret(v)).toEqual([13, 13]);
		expect(press(v, 'Home')).toBe(true);
		expect(caret(v)).toEqual([6, 6]);
		press(v, 'Shift-End');
		expect(caret(v)).toEqual([6, 13]);
	});

	it('are the browser’s own elsewhere', () => {
		vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
		const v = editorWith(doc(p('Star<>ry Night')));
		expect(press(v, 'End')).toBe(false);
	});
});

describe('Turn into’s keys', () => {
	it('every row names its key, and the ⌘⌥ digits block selection binds are the same ones', () => {
		expect(TURN_INTO.map((t) => keyLabel(t.key))).toEqual(['⌘⌥0', '⌘⌥1', '⌘⌥2', '⌘⌥3', '⌘⌥5', '⌘⌥6', '⌘⌥4', '⌘⌥7', '⌘⇧>', '⌘⌥8']);
		expect(TURN_KEYS).toEqual({ '0': 'text', '1': 'h1', '2': 'h2', '3': 'h3', '4': 'todo', '5': 'bullet', '6': 'ordered', '7': 'toggle', '8': 'code' });
	});

	it('⌘⌥1 from the key a Mac sends (⌥1 types ¡) turns the line', () => {
		const v = editorWith(doc(p('Star<>ry Night')));
		v.dom.dispatchEvent(macDigit('1'));
		expect(blockNames(v)).toEqual(['heading']);
	});
});
