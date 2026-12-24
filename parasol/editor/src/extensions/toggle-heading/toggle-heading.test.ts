/**
 * Toggle headings: making one (the `/` menu's commands, `> ` in a heading), Backspace
 * back to the heading, the open state kept through a change of level, how it's drawn, and the
 * Markdown round trip (`<summary><h2>…</h2></summary>`), with and without the option.
 */
import { DOMParser } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { slashItemsOf } from '../../core/runtime';
import { fromMarkdown, toMarkdown } from '../../markdown';
import { pageEditorExtensions } from '../../presets/page-editor';
import { schema } from '../../presets/page';
import { docJSON, readDoc } from '../../model/read';
import { editorWith, press, type } from '../../testing';
import { isOpen, togglesIn } from '../toggle';
import { toggleHeading, toggleHeadingLevel, toggleHeadings } from '.';

const extensions = [...pageEditorExtensions, toggleHeadings];

/** An editor on this Markdown, the caret at the end of the first text containing `at`. */
function editorOn(markdown: string, at: string, offset = at.length, exts = extensions): EditorView {
	const view = editorWith({ node: fromMarkdown(markdown, schema), tags: {} }, { extensions: exts });
	let caret = -1;
	view.state.doc.descendants((n, pos) => {
		if (caret < 0 && n.isText && n.text!.includes(at)) caret = pos + n.text!.indexOf(at) + offset;
	});
	view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, caret)));
	return view;
}
const md = (v: EditorView) => toMarkdown(v.state.doc);
const run = (v: EditorView, level: number) => toggleHeading(level)(v.state, v.dispatch);

describe('making one', () => {
	it('the / menu has Toggle heading 1, 2 and 3 only with the option', () => {
		const v = editorOn('Text', 'Text');
		expect(slashItemsOf(v.state).filter((i) => i.id.startsWith('toggle-h')).map((i) => i.label)).toEqual(['Toggle heading 1', 'Toggle heading 2', 'Toggle heading 3']);
		const w = editorOn('Text', 'Text', 4, pageEditorExtensions);
		expect(slashItemsOf(w.state).some((i) => i.id.startsWith('toggle-h'))).toBe(false);
	});

	it('a line becomes an open toggle heading, its title the line, the caret where it was', () => {
		const v = editorOn('Questions', 'Ques', 4);
		expect(run(v, 2)).toBe(true);
		expect(md(v)).toBe('<details>\n<summary><h2>Questions</h2></summary>\n</details>');
		expect(v.state.selection.$from.parentOffset).toBe(4);
		expect(isOpen(v.state, togglesIn(v.state.doc)[0].pos)).toBe(true);
		expect(toggleHeadingLevel(v.state)).toBe(2);
	});

	it('on a toggle, it makes its title that heading, and the same level again does nothing', () => {
		const v = editorOn('<details>\n<summary>FAQ</summary>\n\nAnswer.\n\n</details>', 'FAQ');
		expect(run(v, 3)).toBe(true);
		expect(md(v)).toBe('<details>\n<summary><h3>FAQ</h3></summary>\n\nAnswer.\n\n</details>');
		expect(run(v, 3)).toBe(false);
	});

	it('`> ` at the start of a heading makes it a toggle heading of its level; elsewhere a plain toggle', () => {
		const v = editorOn('## Shipping', 'Shipping', 0);
		type(v, '> ');
		expect(md(v)).toBe('<details>\n<summary><h2>Shipping</h2></summary>\n</details>');
		const w = editorOn('Plain', 'Plain', 0);
		type(w, '> ');
		expect(md(w)).toBe('<details>\n<summary>Plain</summary>\n</details>');
	});

	it('without the option, `> ` in a heading makes a plain toggle, as before', () => {
		const v = editorOn('## Shipping', 'Shipping', 0, pageEditorExtensions);
		type(v, '> ');
		expect(md(v)).toBe('<details>\n<summary>Shipping</summary>\n</details>');
	});

	it('Backspace straight after puts the heading and the typed `> ` back; undo the heading', () => {
		const v = editorOn('## Shipping', 'Shipping', 0);
		type(v, '> ');
		press(v, 'Backspace');
		expect(md(v)).toBe('## > Shipping');
		const w = editorOn('## Shipping', 'Shipping', 0);
		type(w, '> ');
		press(w, 'Mod-z');
		expect(w.state.doc.firstChild!.type.name).toBe('heading');
	});
});

describe('Backspace', () => {
	it('at the start of the title turns it back into that heading, its blocks under it', () => {
		const v = editorOn('<details>\n<summary><h2>Shipping</h2></summary>\n\nTwo days.\n\n</details>', 'Shipping', 0);
		press(v, 'Backspace');
		expect(v.state.doc.firstChild!.type.name).toBe('heading');
		expect(v.state.doc.firstChild!.attrs.level).toBe(2);
		expect(v.state.doc.textContent).toBe('ShippingTwo days.');
	});

	it('in a plain toggle it makes a paragraph, as before', () => {
		const v = editorOn('<details>\n<summary>Plain</summary>\n</details>', 'Plain', 0);
		press(v, 'Backspace');
		expect(md(v)).toBe('Plain');
	});
});

describe('open or closed', () => {
	it('is kept when its level changes', () => {
		const v = editorOn('<details>\n<summary><h1>Big</h1></summary>\n\nInside.\n\n</details>', 'Big');
		const at = () => togglesIn(v.state.doc)[0].pos;
		expect(isOpen(v.state, at())).toBe(false);
		run(v, 2);
		expect(isOpen(v.state, at())).toBe(false);
		press(v, 'Mod-Enter');
		expect(isOpen(v.state, at())).toBe(true);
		run(v, 3);
		expect(isOpen(v.state, at())).toBe(true);
	});
});

describe('drawn', () => {
	it('as its heading inside the summary, with the level on the toggle for the chevron', () => {
		const v = editorOn('<details>\n<summary><h2>Shipping</h2></summary>\n</details>', 'Shipping');
		const title = v.dom.querySelector('.pm-toggle-summary')!;
		expect(title.tagName).toBe('H2');
		expect(v.dom.querySelector<HTMLElement>('.pm-toggle')!.dataset.heading).toBe('2');
		run(v, 1);
		expect(v.dom.querySelector('.pm-toggle-summary')!.tagName).toBe('H1');
	});

	it('reads and writes HTML as <summary><h2>', () => {
		const dom = document.createElement('div');
		dom.innerHTML = '<details><summary><h3>Title</h3></summary><p>Body</p></details><details><summary>Plain</summary></details>';
		const d = DOMParser.fromSchema(schema).parse(dom);
		expect(d.firstChild!.firstChild!.attrs.heading).toBe(3);
		expect(d.child(1).firstChild!.attrs.heading).toBe(0);
		expect(toMarkdown(d)).toBe('<details>\n<summary><h3>Title</h3></summary>\n\nBody\n\n</details>\n\n<details>\n<summary>Plain</summary>\n</details>');
	});
});

describe('JSON', () => {
	it('a plain toggle saves as before (no heading attribute); a toggle heading saves and reads its level', () => {
		const plain = docJSON(fromMarkdown('<details>\n<summary>Plain</summary>\n</details>', schema)) as { content: { content: { attrs?: unknown }[] }[] };
		expect(plain.content[0].content[0].attrs).toBeUndefined();
		const json = docJSON(fromMarkdown('<details>\n<summary><h2>Big</h2></summary>\n</details>', schema)) as { content: { content: { attrs?: { heading?: number } }[] }[] };
		expect(json.content[0].content[0].attrs?.heading).toBe(2);
		expect(readDoc(schema, json).doc.firstChild!.firstChild!.attrs.heading).toBe(2);
	});
});

describe('Markdown', () => {
	it('round-trips each level, inline formatting and nesting', () => {
		const text = '<details>\n<summary><h1>One **bold**</h1></summary>\n\n<details>\n<summary><h3>Inner</h3></summary>\n\nText.\n\n</details>\n\n</details>';
		const d = fromMarkdown(text, schema);
		expect(toMarkdown(d)).toBe(text);
		expect(toMarkdown(fromMarkdown(toMarkdown(d), schema))).toBe(text);
	});

	it('a heading tag that isn’t the whole summary stays text', () => {
		const text = '<details>\n<summary>Read <h2>this</h2></summary>\n</details>';
		const d = fromMarkdown(text, schema);
		expect(d.firstChild!.firstChild!.attrs.heading).toBe(0);
	});

	it('plain toggles write as they always have', () => {
		const text = '<details>\n<summary>Plain</summary>\n\nBody.\n\n</details>';
		expect(toMarkdown(fromMarkdown(text, schema))).toBe(text);
	});
});
