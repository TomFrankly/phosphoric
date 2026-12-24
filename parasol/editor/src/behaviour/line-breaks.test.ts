// Line breaks inside a block. The schema models one as a `hard_break` node; a "\n" left in a text
// node (a video description read in as one run of text) shows as a line break, because the page
// wraps text `pre-wrap`, until the first keystroke in its block: the browser edits the DOM and
// ProseMirror reads the block back with every newline folded into a space. So a page is read with
// each "\n" outside code as a `hard_break` (model/normalize.ts), and typing, deleting, pasting and
// undo keep them. Typing here goes through the DOM (`typeInDom`), as a browser's does.
import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { docJSON } from '../model/read';
import { readPage } from '../presets/page';
import { bullet, callout, code, deleteInDom, doc, editorWith, h2, p, paste, press, quote, summary, table, td, todo, toggle, tr, typeInDom, withoutIds, type Built, type TaggedDoc } from '../testing';

/** Shaped like a YouTube video's description: lines, blank lines between groups, links, a rule of dashes, emoji. */
const DESCRIPTION = [
	'Brand new to the app: tab blocks.',
	'',
	'🧠 The full template:',
	'https://example.com/template/',
	'',
	'✈️ Our web clipper:',
	'https://example.com/clipper/',
	'',
	'🐦 Connect with me:',
	'--------',
	'Twitter ➔ https://example.com/twitter',
	'Music ➔ https://example.com/music',
].join('\n');

/** The page's text, a line break as "\n" and blocks one per line. */
const textOf = (node: PMNode) => node.textBetween(0, node.content.size, '\n', (leaf) => (leaf.type.name === 'hard_break' ? '\n' : ''));

/** The editor open on a page saved as `built`'s JSON, read as PageEditor reads one. */
function opened(built: TaggedDoc): EditorView {
	return editorWith({ node: readPage(built.node.toJSON()).doc, tags: {} });
}

/** Puts the caret right after the first `text` on the page. */
function caretAfter(view: EditorView, text: string) {
	let at = -1;
	view.state.doc.descendants((node, pos) => {
		if (at < 0 && node.isText && node.text!.includes(text)) at = pos + node.text!.indexOf(text) + text.length;
		return at < 0;
	});
	if (at < 0) throw new Error(`caretAfter: no "${text}" on the page`);
	view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)));
}

const breaks = (node: PMNode) => {
	let n = 0;
	node.descendants((d) => void (d.type.name === 'hard_break' && n++));
	return n;
};
const LINES = DESCRIPTION.split('\n').length;
const typed = DESCRIPTION.replace('Brand', 'BrandX');

/** Every block that holds text with line breaks, holding the description. */
const holders: [string, (t: string) => Built][] = [
	['a paragraph', (t) => p(t)],
	['a heading', (t) => h2(t)],
	['a bullet row', (t) => bullet(t)],
	['a to-do row', (t) => todo(t)],
	['a quote', (t) => quote(p(t))],
	['a callout', (t) => callout(p(t))],
	['a toggle’s title', (t) => toggle(summary(t), p('inside'))],
	['a table cell', (t) => table(tr(td(t), td('b')))],
];

describe('line breaks in a block', () => {
	it.each(holders)('%s keeps them as you type, delete and undo', (_name, holder) => {
		const view = opened(doc(holder(DESCRIPTION)));
		expect(breaks(view.state.doc)).toBe(LINES - 1);
		caretAfter(view, 'Brand');
		typeInDom(view, 'X');
		expect(textOf(view.state.doc)).toContain(typed);
		expect(breaks(view.state.doc)).toBe(LINES - 1);
		deleteInDom(view, 1);
		expect(textOf(view.state.doc)).toContain(DESCRIPTION);
		typeInDom(view, 'Y');
		press(view, 'Mod-z');
		expect(textOf(view.state.doc)).toContain(DESCRIPTION);
		expect(breaks(view.state.doc)).toBe(LINES - 1);
	});

	it('pasting into such a block keeps its line breaks and the pasted text’s own', () => {
		const view = opened(doc(p(DESCRIPTION)));
		caretAfter(view, 'Brand');
		paste(view, { html: '<span style="white-space: pre-wrap;">one\ntwo</span>', text: 'one\ntwo' });
		expect(textOf(view.state.doc)).toBe(DESCRIPTION.replace('Brand', 'Brandone\ntwo'));
		press(view, 'Mod-z');
		expect(textOf(view.state.doc)).toBe(DESCRIPTION);
	});

	it('pasted text from a page that keeps its newlines with CSS keeps them as line breaks', () => {
		const view = editorWith(doc(p('<>')));
		paste(view, { html: '<div><span style="white-space: pre-wrap">Intro:\nhttps://example.com/a/</span></div>', text: 'Intro:\nhttps://example.com/a/' });
		expect(textOf(view.state.doc)).toBe('Intro:\nhttps://example.com/a/');
		expect(breaks(view.state.doc)).toBe(1);
	});

	it('a pasted <pre> into a paragraph keeps its lines', () => {
		const view = editorWith(doc(p('x<>')));
		paste(view, { html: '<pre>one\ntwo</pre>', text: 'one\ntwo' });
		expect(view.state.doc.firstChild!.type.name).toBe('paragraph');
		expect(breaks(view.state.doc)).toBe(1);
		expect(textOf(view.state.doc)).toBe('xone\ntwo');
		typeInDom(view, 'Z');
		expect(textOf(view.state.doc)).toBe('xone\ntwoZ');
	});

	it('a code block keeps its newlines as text', () => {
		const view = opened(doc(code('a\nb\nc')));
		expect(view.state.doc.firstChild!.textContent).toBe('a\nb\nc');
		caretAfter(view, 'a');
		typeInDom(view, 'X');
		expect(view.state.doc.firstChild!.textContent).toBe('aX\nb\nc');
		expect(breaks(view.state.doc)).toBe(0);
	});

	it('load, type one character, save: only that character changes', () => {
		// As the bench maps a description: a paragraph per run between blank lines, a hard break per line.
		const lines = (run: string) => run.split('\n').flatMap((line, i) => [...(i ? [{ type: 'hard_break' }] : []), ...(line ? [{ type: 'text', text: line }] : [])]);
		const page = (text: string) => ({ type: 'doc', content: text.split('\n\n').map((run) => ({ type: 'paragraph', content: lines(run) })) });
		const view = editorWith({ node: readPage(page(DESCRIPTION)).doc, tags: {} });
		caretAfter(view, 'Brand');
		typeInDom(view, 'X');
		expect(withoutIds(docJSON(view.state.doc))).toEqual(page(typed));
	});

	it('a page saved with newlines in its text reads them as line breaks, and saves only the character typed', () => {
		const view = opened(doc(p(DESCRIPTION)));
		caretAfter(view, 'Brand');
		typeInDom(view, 'X');
		const saved = readPage(docJSON(view.state.doc)).doc;
		expect(textOf(saved)).toBe(typed);
		expect(saved.childCount).toBe(1);
	});

	it('reads "\\r\\n" and "\\r" as line breaks too', () => {
		const read = readPage({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a\r\nb\rc' }] }] }).doc;
		expect(breaks(read)).toBe(2);
		expect(textOf(read)).toBe('a\nb\nc');
	});

});
