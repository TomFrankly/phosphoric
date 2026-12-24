// Mark keys, block type keys and undo, key by key (targets: the keys Notion
// has). `it.fails` rows are targets: flip them to `it` once built.
import { TextSelection } from 'prosemirror-state';
import { describe, it } from 'vitest';
import { setColor } from '../extensions/color';
import { bullet, check, code, doc, editorWith, em, expectDoc, h1, h2, h3, inlineCode, numbered, p, press, quote, select, strike, strong, textColor, todo, toggle, type, u, type Case } from '../testing';

describe('mark keys', () => {
	const cases: Case[] = [
		['Mod+B makes the selection bold', doc(p('a<a>bc<b>d')), 'Mod-b', doc(p('a<a>', strong('bc'), '<b>d'))],
		['Mod+B again takes it off', doc(p('a<a>', strong('bc'), '<b>d')), 'Mod-b', doc(p('a<a>bc<b>d'))],
		// Notion and Google Docs make it all bold; bold comes off only when all of it is bold.
		['Mod+B on part-bold text makes it all bold', doc(p('<a>a', strong('b'), 'c<b>')), 'Mod-b', doc(p('<a>', strong('abc'), '<b>'))],
		['Mod+B on part-bold text across blocks makes it all bold', doc(p('<a>a'), p(strong('b<b>'))), 'Mod-b', doc(p('<a>', strong('a')), p(strong('b<b>')))],
		['Mod+Shift+X strikethrough too (Slack’s and Bear’s key)', doc(p('<a>ab<b>')), 'Mod-Shift-x', doc(p('<a>', strike('ab'), '<b>'))],
		['Mod+I italic', doc(p('<a>ab<b>')), 'Mod-i', doc(p('<a>', em('ab'), '<b>'))],
		['Mod+U underline', doc(p('<a>ab<b>')), 'Mod-u', doc(p('<a>', u('ab'), '<b>'))],
		['Mod+Shift+S strikethrough', doc(p('<a>ab<b>')), 'Mod-Shift-s', doc(p('<a>', strike('ab'), '<b>'))],
		['Mod+E inline code', doc(p('<a>ab<b>')), 'Mod-e', doc(p('<a>', inlineCode('ab'), '<b>'))],
		['Mod+` inline code', doc(p('<a>ab<b>')), 'Mod-`', doc(p('<a>', inlineCode('ab'), '<b>'))],
		['Mod+B at the caret: what’s typed next is bold', doc(p('a<>')), ['Mod-b', { type: 'x' }], doc(p('a', strong('x'), '<>'))],
		['across blocks', doc(p('a<a>b'), bullet('c<b>d')), 'Mod-b', doc(p('a<a>', strong('b')), bullet(strong('c'), '<b>d'))],
		['in a quote', doc(quote(p('<a>ab<b>'))), 'Mod-i', doc(quote(p('<a>', em('ab'), '<b>')))],
		['in code: nothing', doc(code('<a>ab<b>')), 'Mod-b', doc(code('<a>ab<b>'))],
	];
	it.each(cases)('%s', check);

	it.todo('Mod+K adds or edits a link (Notion; the link bar)');
	it('Mod+Shift+H applies the last color picked (Notion)', () => {
		const view = editorWith(doc(p('<a>ab<b>'), p('cd')));
		setColor('textColor', 'red')(view.state, view.dispatch);
		select(view, doc(p('ab'), p('<a>cd<b>')));
		press(view, 'Mod-Shift-h');
		expectDoc(view, doc(p(textColor('red', 'ab')), p('<a>', textColor('red', 'cd'), '<b>')));
	});
});

describe('block type keys', () => {
	const cases: Case[] = [
		['Mod+Alt+1 heading 1', doc(p('a<>')), 'Mod-Alt-1', doc(h1('a<>'))],
		['Mod+Alt+2 heading 2', doc(p('a<>')), 'Mod-Alt-2', doc(h2('a<>'))],
		['Mod+Alt+3 heading 3', doc(p('a<>')), 'Mod-Alt-3', doc(h3('a<>'))],
		['Mod+Alt+0 back to text', doc(h2('a<>')), 'Mod-Alt-0', doc(p('a<>'))],
		['Mod+Alt+C code block', doc(p('a<>')), 'Mod-Alt-c', doc(code('a<>'))],
		['Mod+Shift+> wraps in a quote', doc(p('a<>')), 'Mod-Shift->', doc(quote(p('a<>')))],
		['Mod+Alt+1 on a list row makes it a heading (its depth goes)', doc(bullet(1, 'a<>')), 'Mod-Alt-1', doc(h1('a<>'))],
	];
	it.each(cases)('%s', check);

	// Notion's block type keys: Mod+Alt 4 to-do, 5 bullet, 6 numbered, 8 code.
	const notion: Case[] = [
		['Mod+Alt+4 to-do', doc(p('a<>')), 'Mod-Alt-4', doc(todo('a<>'))],
		['Mod+Alt+5 bullet', doc(p('a<>')), 'Mod-Alt-5', doc(bullet('a<>'))],
		['Mod+Alt+6 numbered', doc(p('a<>')), 'Mod-Alt-6', doc(numbered('a<>'))],
		['Mod+Alt+7 toggle', doc(p('a<>')), 'Mod-Alt-7', doc(toggle('a<>'))],
		['Mod+Alt+8 code', doc(p('a<>')), 'Mod-Alt-8', doc(code('a<>'))],
	];
	it.each(notion)('%s', check);
	// Mod+Alt+9 (page) is in notion-keys.test.ts.
});

describe('undo and redo', () => {
	const cases: Case[] = [
		['Mod+Z undoes a mark', doc(p('<a>ab<b>')), ['Mod-b', 'Mod-z'], doc(p('ab'))],
		['Mod+Shift+Z redoes it', doc(p('<a>ab<b>')), ['Mod-b', 'Mod-z', 'Mod-Shift-z'], doc(p(strong('ab')))],
		['Mod+Y redoes it', doc(p('<a>ab<b>')), ['Mod-b', 'Mod-z', 'Mod-y'], doc(p(strong('ab')))],
		['Mod+Z undoes an Enter', doc(p('ab<>cd')), ['Enter', 'Mod-z'], doc(p('ab<>cd'))],
		['Mod+Z undoes a Tab', doc(bullet('a'), bullet('<>b')), ['Tab', 'Mod-z'], doc(bullet('a'), bullet('<>b'))],
		// Undo puts the selection back where it was before the change.
		['undoing a mark gives back the selection it was made on', doc(p('a<a>bc<b>d')), ['Mod-b', 'Mod-z'], doc(p('a<a>bc<b>d'))],
	];
	it.each(cases)('%s', check);
});

describe('undo steps', () => {
	// Typing undoes a phrase at a time: a step closes every 10 characters or at . ! ?, and every
	// command (Enter, Tab, a mark, a rule, a paste) is one step of its own.
	const cases: Case[] = [
		['typing undoes 10 characters at a time', doc(p('<>')), [{ type: 'abcdefghijklmnopqrstuvwxy' }, 'Mod-z'], doc(p('abcdefghijklmnopqrst<>'))],
		['twice: 10 more', doc(p('<>')), [{ type: 'abcdefghijklmnopqrstuvwxy' }, 'Mod-z', 'Mod-z'], doc(p('abcdefghij<>'))],
		['a sentence end closes the step', doc(p('<>')), [{ type: 'Hi. You' }, 'Mod-z'], doc(p('Hi.<>'))],
		['? and ! close it too', doc(p('<>')), [{ type: 'Why? Oh! No' }, 'Mod-z', 'Mod-z'], doc(p('Why?<>'))],
		['Enter is a step of its own, apart from the typing either side', doc(p('<>')), [{ type: 'ab' }, 'Enter', { type: 'cd' }, 'Mod-z'], doc(p('ab'), p('<>'))],
		['then the Enter', doc(p('<>')), [{ type: 'ab' }, 'Enter', { type: 'cd' }, 'Mod-z', 'Mod-z'], doc(p('ab<>'))],
		['a mark key is a step of its own', doc(p('ab<>')), [{ type: 'cd' }, (v) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 4, 5))), 'Mod-b', 'Mod-z'], doc(p('abc<a>d<b>'))],
		['a Tab is a step of its own', doc(bullet('a'), bullet('<>')), [{ type: 'b' }, 'Tab', { type: 'c' }, 'Mod-z', 'Mod-z'], doc(bullet('a'), bullet('b<>'))],
		['redo goes forward a step at a time', doc(p('<>')), [{ type: 'ab' }, 'Enter', { type: 'cd' }, 'Mod-z', 'Mod-z', 'Mod-Shift-z'], doc(p('ab'), p('<>'))],
	];
	it.each(cases)('%s', check);
	it('undo puts the caret back where the typing was, wherever it is now', () => {
		const view = editorWith(doc(p('ab<>'), p('xy')));
		type(view, 'cd');
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>'), p('xy')));
	});
});
