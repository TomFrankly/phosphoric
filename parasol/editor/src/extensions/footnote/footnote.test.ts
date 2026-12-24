/**
 * Footnotes: inserting one, the `[^label]` rules, the numbers following
 * the references' order (labels kept in step), jumping to a note and back, and the Markdown round
 * trip; and the page without the option, where `[^1]` stays text.
 */
import { DOMParser, type Node } from 'prosemirror-model';
import { NodeSelection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { buildEditor } from '../../core/create';
import { keyChains, normalize } from '../../core/keys';
import { buildSchema } from '../../core/schema';
import { fromMarkdown, toMarkdown } from '../../markdown';
import { pageEditorExtensions } from '../../presets/page-editor';
import { pageSchemaWith, schema as pageSchema } from '../../presets/page';
import { editorWith, press, type } from '../../testing';
import { footnoteNumbersKey, footnotes, goToReference, relabelling } from '.';

const extensions = [...pageEditorExtensions, footnotes];
const schema = buildSchema(extensions);

/** An editor on this Markdown, the caret at `|` (taken out of the text). */
function editorOn(markdown: string): EditorView {
	const at = markdown.indexOf('|');
	const doc = fromMarkdown(markdown.replace('|', '⁣'), schema);
	let caret = -1;
	doc.descendants((n, pos) => {
		if (n.isText && caret < 0) {
			const k = n.text!.indexOf('⁣');
			if (k >= 0) caret = pos + k;
		}
	});
	const clean = fromMarkdown(markdown.replace('|', ''), schema);
	const view = editorWith({ node: clean, tags: {} }, { extensions });
	if (at >= 0 && caret >= 0) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, caret)));
	return view;
}
const md = (v: EditorView) => toMarkdown(v.state.doc);
/** The numbers the references show, in page order. */
const shown = (v: EditorView) => [...v.dom.querySelectorAll('sup.pm-footnote-ref')].map((el) => el.textContent);

describe('the nodes', () => {
	it('are in the schema only with the option', () => {
		expect(pageSchema.nodes.footnote).toBeUndefined();
		expect(pageSchemaWith({ footnotes: true }).nodes.footnote_ref).toBeDefined();
		// The label isn't the block id.
		expect(Object.keys(schema.nodes.footnote.spec.attrs ?? {})).toContain('label');
		expect(schema.nodes.footnote.spec.attrs?.label).toBeDefined();
	});

	it('go through HTML as they were', () => {
		const v = editorOn('One|.');
		const html = '<p>Text<sup data-footnote-ref="1">1</sup>.</p><div data-footnote="1">The note.</div>';
		const dom = document.createElement('div');
		dom.innerHTML = html;
		const doc = DOMParser.fromSchema(v.state.schema).parse(dom);
		expect(toMarkdown(doc)).toBe('Text[^1].\n\n[^1]: The note.');
	});
});

describe('inserting', () => {
	it('⌘⇧8 puts a reference after the caret and the caret in its new note', () => {
		const v = editorOn('Pika|chu.');
		press(v, 'Mod-Shift-8');
		expect(md(v)).toBe('Pika[^1]chu.\n\n[^1]:');
		expect(v.state.selection.$from.parent.type.name).toBe('footnote');
		type(v, 'A note.');
		expect(md(v)).toBe('Pika[^1]chu.\n\n[^1]: A note.');
		expect(shown(v)).toEqual(['1']);
	});

	it('a footnote put before another takes number 1, and the labels follow', () => {
		const v = editorOn('First| and second[^1].\n\n[^1]: The old one.');
		press(v, 'Mod-Shift-8');
		type(v, 'The new one.');
		expect(md(v)).toBe('First[^1] and second[^2].\n\n[^1]: The new one.\n[^2]: The old one.');
		expect(shown(v)).toEqual(['1', '2']);
	});

	it('is one undo step, labels and all', () => {
		const v = editorOn('First| and second[^1].\n\n[^1]: Old.');
		press(v, 'Mod-Shift-8');
		press(v, 'Mod-z');
		expect(md(v)).toBe('First and second[^1].\n\n[^1]: Old.');
	});

	it('not in code or in a note, where ⌘⇧8 does nothing (it is not the bulleted list here)', () => {
		const v = editorOn('`co|de`');
		press(v, 'Mod-Shift-8');
		expect(md(v)).toBe('`code`');
		const w = editorOn('Text[^1].\n\n[^1]: A no|te.');
		press(w, 'Mod-Shift-8');
		expect(md(w)).toBe('Text[^1].\n\n[^1]: A note.');
	});

	it('the / menu and the format bar have Footnote', async () => {
		const { slashItemsOf, barItemsOf } = await import('../../core/runtime');
		const v = editorOn('a|');
		expect(slashItemsOf(v.state).some((i) => i.id === 'footnote')).toBe(true);
		expect(barItemsOf(v.state).some((i) => i.id === 'footnote')).toBe(true);
	});
});

describe('typing', () => {
	it('[^label] mid-line makes a reference and an empty note for it', () => {
		const v = editorOn('Text|');
		type(v, '[^grid]');
		expect(md(v)).toBe('Text[^grid]\n\n[^grid]:');
		// The caret stays in the sentence.
		expect(v.state.selection.$from.parent.type.name).toBe('paragraph');
	});

	it('[^label]: at a line’s start makes the line that footnote’s note', () => {
		const v = editorOn('Text[^1].|');
		press(v, 'Enter');
		type(v, '[^1]: Typed note.');
		expect(md(v)).toBe('Text[^1].\n\n[^1]: Typed note.');
		expect(v.state.doc.lastChild!.type.name).toBe('footnote');
	});

	it('[^1] in inline code stays text', () => {
		const v = editorOn('`a|b`');
		type(v, '[^1]');
		expect(md(v)).toBe('`a[^1]b`');
	});
});

describe('numbers', () => {
	it('follow the order of the first references; a note nothing refers to has none', () => {
		const v = editorOn('B[^b] then A[^a] then B again[^b].\n\n[^a]: A.\n\n[^b]: B.\n\n[^z]: Unused.');
		expect(shown(v)).toEqual(['1', '2', '1']);
		expect(v.dom.querySelector('[data-footnote="z"]')!.classList.contains('pm-footnote-unused')).toBe(true);
		expect(v.dom.querySelector('[data-footnote="b"] .pm-footnote-back')!.textContent).toBe('1');
	});

	it('deleting a reference renumbers the ones after it, number labels too', () => {
		const v = editorOn('One[^1] two[^2] three[^3].\n\n[^1]: a\n[^2]: b\n[^3]: c');
		let at = -1;
		v.state.doc.descendants((n, pos) => {
			if (n.type.name === 'footnote_ref' && n.attrs.label === '1') at = pos;
		});
		v.dispatch(v.state.tr.delete(at, at + 1));
		expect(md(v)).toBe('One two[^1] three[^2].\n\n[^1]: b\n[^2]: c\n[^3]: a');
		expect(shown(v)).toEqual(['1', '2']);
	});

	it('relabelling swaps numbers without losing one, and leaves names alone', () => {
		const d = fromMarkdown('A[^2] B[^name] C[^1].\n\n[^1]: one\n[^2]: two\n[^name]: n', schema);
		expect([...relabelling(d)]).toEqual([
			['2', '1'],
			['1', '3'],
		]);
	});

	it('typing elsewhere keeps the numbers without working them out again', () => {
		const v = editorOn('Text[^1] and |more.\n\n[^1]: Note.');
		const before = footnoteNumbersKey.getState(v.state);
		type(v, 'x');
		expect(footnoteNumbersKey.getState(v.state)).not.toBe(before);
		expect(shown(v)).toEqual(['1']);
	});
});

describe('keys', () => {
	it('⌘⇧8 and ⌘⌥8 run Footnote first, and ⌘⌥F is left to the app (its Full Screen)', () => {
		const opts = { placeholder: '', onchange: () => {}, onmenus: () => {}, onslashkey: () => false, onerror: () => {} };
		const { ctx } = buildEditor(extensions, opts);
		const chains = Object.fromEntries(keyChains(extensions, ctx).map((k) => [k.key, k.chain.map((b) => `${b.from} ${typeof b.run === 'string' ? b.run : 'own'}`)]));
		const at = (key: string) => chains[normalize(key)];
		expect(at('Mod-Shift-8')).toEqual(['footnotes footnote.insert', 'footnotes own', 'list list.bullet']);
		expect(at('Mod-Alt-8')?.[0]).toBe('footnotes footnote.jump');
		expect(at('Mod-Alt-8')).toContain('code code.set');
		expect(at('Mod-Alt-f')).toBeUndefined();
		expect(at('Mod-Alt-Shift-f')).toBeUndefined();
	});
});

describe('jumping', () => {
	it('Enter on a selected reference goes to the end of its note', () => {
		const v = editorOn('Text[^1].\n\n[^1]: The note.');
		v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, 5)));
		press(v, 'Enter');
		const $from = v.state.selection.$from;
		expect($from.parent.type.name).toBe('footnote');
		expect($from.parentOffset).toBe($from.parent.content.size);
	});

	it('⌘⌥8 goes from a note back to its reference, and from there to the note again', () => {
		const v = editorOn('Text[^1].\n\n[^1]: The no|te.');
		press(v, 'Mod-Alt-8');
		expect(v.state.selection).toBeInstanceOf(NodeSelection);
		expect((v.state.selection as NodeSelection).node.type.name).toBe('footnote_ref');
		press(v, 'Mod-Alt-8');
		expect(v.state.selection.$from.parent.type.name).toBe('footnote');
	});

	it('away from a footnote, ⌘⌥8 still turns the block into code (Notion’s key)', () => {
		const v = editorOn('Pl|ain[^1].\n\n[^1]: The note.');
		press(v, 'Mod-Alt-8');
		expect(v.state.doc.firstChild!.type.name).toBe('code_block');
	});

	it('the jump to a reference with no note makes the note', () => {
		const v = editorOn('Text[^1].');
		v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, 5)));
		press(v, 'Enter');
		expect(md(v)).toBe('Text[^1].\n\n[^1]:');
	});

	it('a press on a note’s number goes back to the reference', () => {
		const v = editorOn('Text[^1].\n\n[^1]: The no|te.');
		const back = v.dom.querySelector<HTMLElement>('.pm-footnote-back')!;
		back.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		expect((v.state.selection as NodeSelection).node?.type.name).toBe('footnote_ref');
		expect(goToReference(v, 'missing')).toBe(false);
	});
});

describe('Markdown', () => {
	const roundTrip = (text: string, s = schema): Node => {
		const d = fromMarkdown(text, s);
		expect(toMarkdown(fromMarkdown(toMarkdown(d), s))).toBe(toMarkdown(d));
		return d;
	};

	it('round-trips references, notes with formatting, and the order', () => {
		const text = 'One[^1] and **two[^2]**.\n\n[^1]: A *note*.\n[^2]: Another.';
		expect(toMarkdown(roundTrip(text))).toBe(text);
	});

	it('an editor’s page writes as it reads', () => {
		const text = 'Grids save.[^1]\n\n- A row with a note[^2]\n\n[^1]: In your browser.\n[^2]: Rows too.';
		const v = editorOn(text);
		expect(md(v)).toBe(text);
	});

	it('without the option, [^1] and its note line are text and nothing is lost', () => {
		const text = 'Text[^1].\n\n[^1]: The note.';
		const d = fromMarkdown(text, pageSchema);
		expect(d.textContent).toContain('[^1]');
		const back = fromMarkdown(toMarkdown(d), pageSchema);
		expect(back.textContent).toBe(d.textContent);
		// Read with footnotes later, it is footnotes again.
		expect(toMarkdown(fromMarkdown(toMarkdown(d), schema)).replace(/\\/g, '')).toContain('[^1]');
	});
});
