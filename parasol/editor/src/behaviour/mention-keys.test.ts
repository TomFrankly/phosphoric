// Keys around a mention chip. Deleting the line break after a chip
// (Backspace at the start of the next line, or Delete at the end of the chip's) takes only the break,
// never the chip. A new mention's space goes when punctuation is typed straight after it, as one
// undo step that puts the space back.
import { describe, expect, it } from 'vitest';
import { Slice } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { undo } from '../extensions/history';
import { insertMention } from '../extensions/mention';
import { br, caretAt, check, doc, editorWith, expectDoc, mention, p, type, type Case } from '../testing';

const chip = () => mention('page:1', 'Launch plan');

describe('deleting the line break after a mention', () => {
	const rows: Case[] = [
		['Backspace at the start of the next paragraph joins it; the chip stays', doc(p('a ', chip()), p('<>next')), 'Backspace', doc(p('a ', chip(), '<>next'))],
		['Backspace in an empty paragraph after it: the paragraph goes; the chip stays', doc(p('a ', chip()), p('<>')), 'Backspace', doc(p('a ', chip(), '<>'))],
		['Backspace after a hard break after it: the break goes; the chip stays', doc(p('a ', chip(), br(), '<>next')), 'Backspace', doc(p('a ', chip(), '<>next'))],
		['Backspace after a hard break ending the line: the break goes', doc(p('a ', chip(), br(), '<>')), 'Backspace', doc(p('a ', chip(), '<>'))],
		['Delete at the end of its line joins the next paragraph; the chip stays', doc(p('a ', chip(), '<>'), p('next')), 'Delete', doc(p('a ', chip(), '<>next'))],
		['Delete before a hard break after it: the break goes; the chip stays', doc(p('a ', chip(), '<>', br(), 'next')), 'Delete', doc(p('a ', chip(), '<>next'))],
		['a chip alone on its line: Backspace on the next joins', doc(p(chip()), p('<>next')), 'Backspace', doc(p(chip(), '<>next'))],
	];
	it.each(rows)('%s', check);
});

describe('the space after a new mention', () => {
	const inserted = () => {
		const view = editorWith(doc(p('see <>')));
		insertMention({ id: 'page:1', label: 'Launch plan' })(view.state, view.dispatch);
		expectDoc(view, doc(p('see ', chip(), ' <>')));
		return view;
	};
	it.each(['.', ',', ';', ':', '!', '?', ')', ']', '"', '”', '’'])('%s sits against the chip', (ch) => {
		const view = inserted();
		type(view, ch);
		expectDoc(view, doc(p('see ', chip(), `${ch}<>`)));
	});
	it('a letter keeps the space', () => {
		const view = inserted();
		type(view, 'x');
		expectDoc(view, doc(p('see ', chip(), ' x<>')));
	});
	it('only straight after it: after a word, punctuation keeps its place', () => {
		const view = inserted();
		type(view, 'ok.');
		expectDoc(view, doc(p('see ', chip(), ' ok.<>')));
	});
	it('only the space it added: a second punctuation mark stays after the first', () => {
		const view = inserted();
		type(view, '.)');
		expectDoc(view, doc(p('see ', chip(), '.)<>')));
	});
	it('not after the caret moved away and back', () => {
		const view = inserted();
		const at = view.state.selection.from;
		caretAt(view, at - 1);
		caretAt(view, at);
		type(view, '.');
		expectDoc(view, doc(p('see ', chip(), ' .<>')));
	});
	// A collaborator's edit anywhere in a shared page: y-prosemirror puts the whole page again
	// (one replace of everything) and the caret back where it was. The space still goes (it stayed
	// before: "Ada ." after someone else typed while you were about to).
	const theirEdit = (view: EditorView, keepCaret = true) => {
		const { from } = view.state.selection;
		const { doc } = view.state;
		const tr = view.state.tr.replace(0, doc.content.size, new Slice(doc.content, 0, 0)).setMeta('addToHistory', false);
		if (keepCaret) tr.setSelection(TextSelection.create(tr.doc, from));
		view.dispatch(tr);
	};
	it('after a collaborator’s edit elsewhere, punctuation still sits against the chip', () => {
		const view = editorWith(doc(p('other'), p('see <>')));
		insertMention({ id: 'page:1', label: 'Launch plan' })(view.state, view.dispatch);
		theirEdit(view);
		type(view, '.');
		expectDoc(view, doc(p('other'), p('see ', chip(), '.<>')));
	});
	it('after a collaborator’s edit, not when the caret ended up somewhere else', () => {
		const view = editorWith(doc(p('see ', chip(), ' x')));
		caretAt(view, 1);
		insertMention({ id: 'page:1', label: 'Launch plan' })(view.state, view.dispatch);
		// The caret lands after the other chip's space (before the x).
		const after = view.state.doc.content.size - 2;
		const { doc: d } = view.state;
		view.dispatch(view.state.tr.replace(0, d.content.size, new Slice(d.content, 0, 0)).setSelection(TextSelection.create(view.state.doc, after)));
		type(view, '.');
		expect(view.state.doc.textContent).toBe('@Launch plan see @Launch plan .x');
	});
	it('undo puts the space back, then takes the mention', () => {
		const view = inserted();
		type(view, '.');
		undo(view.state, view.dispatch);
		expectDoc(view, doc(p('see ', chip(), ' <>')));
		undo(view.state, view.dispatch);
		expect(view.state.doc.textContent).toBe('see ');
	});
});
