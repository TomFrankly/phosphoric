// A format turned on at a bare caret stays on for what's typed next:
// ⌘B then typing a word bolds the word, not just its first letter.
import { describe, expect, it } from 'vitest';
import { TextSelection } from 'prosemirror-state';
import { bullet, check, compose, doc, editorWith, em, expectDoc, numbered, p, press, strong, todo, type, type Case } from '../testing';

describe('format mode', () => {
	const cases: Case[] = [
		['⌘B then a word: all of it is bold', doc(p('a <>')), ['Mod-b', { type: 'bold' }], doc(p('a ', strong('bold'), '<>'))],
		['⌘B again turns it off for what comes next', doc(p('a<>')), ['Mod-b', { type: 'bc' }, 'Mod-b', { type: 'de' }], doc(p('a', strong('bc'), 'de<>'))],
		['two formats at once', doc(p('<>')), ['Mod-b', 'Mod-i', { type: 'xy' }], doc(p(strong(em('xy')), '<>'))],
		['Enter ends it', doc(p('<>')), ['Mod-b', { type: 'a' }, 'Enter', { type: 'b' }], doc(p(strong('a')), p('b<>'))],
		['Enter on an empty nested list row ends it', doc(bullet('a'), bullet(1, '<>')), ['Mod-b', 'Enter', { type: 'b' }], doc(bullet('a'), bullet('b<>'))],
	];
	it.each(cases)('%s', check);

	it('Shift-Enter keeps it', () => {
		const view = editorWith(doc(p('<>')));
		press(view, 'Mod-b');
		type(view, 'a');
		press(view, 'Shift-Enter');
		type(view, 'b');
		const marks: string[] = [];
		view.state.doc.descendants((n) => void (n.isText && marks.push(`${n.text}:${n.marks.map((m) => m.type.name).join()}`)));
		expect(marks).toEqual(['a:strong', 'b:strong']);
	});

	it('Backspace beside the caret keeps it', () => {
		const view = editorWith(doc(p('<>')));
		press(view, 'Mod-b');
		type(view, 'ab');
		const at = view.state.selection.from;
		view.dispatch(view.state.tr.delete(at - 1, at));
		type(view, 'c');
		expectDoc(view, doc(p(strong('ac'), '<>')));
	});

	it('moving the caret ends it', () => {
		const view = editorWith(doc(p('xy<>')));
		press(view, 'Mod-b');
		type(view, 'a');
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
		type(view, 'b');
		expectDoc(view, doc(p('bxy', strong('a'))));
	});

	it('undo ends it', () => {
		const view = editorWith(doc(p('<>')));
		press(view, 'Mod-b');
		type(view, 'ab');
		press(view, 'Mod-z');
		type(view, 'c');
		expect(view.state.doc.textContent).toBe('c');
		expect(view.state.doc.firstChild!.firstChild!.marks).toEqual([]);
	});

	it('a composition (IME) gets the format when it ends', async () => {
		const view = editorWith(doc(p('<>')));
		press(view, 'Mod-b');
		type(view, 'a');
		await compose(view, ['n', 'に', 'にほ']);
		type(view, 'z');
		expectDoc(view, doc(p(strong('aにほz'), '<>')));
	});
});

describe('list keys: Google Docs’ ⌘⇧7–9', () => {
	const cases: Case[] = [
		['Mod+Shift+8 bulleted list', doc(p('a<>')), 'Mod-Shift-8', doc(bullet('a<>'))],
		['Mod+Shift+9 to-do list (Google Docs’ checklist)', doc(p('a<>')), 'Mod-Shift-9', doc(todo('a<>'))],
		['Mod+Shift+7 numbered list (Google Docs)', doc(p('a<>')), 'Mod-Shift-7', doc(numbered('a<>'))],
	];
	it.each(cases)('%s', check);
});
