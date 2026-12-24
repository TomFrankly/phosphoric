// Code blocks, key by key.
// Making one by Markdown is in input-rules.test.ts, pasting into one in paste.test.ts.
// `it.fails` rows are targets: flip them to `it` once built.
import { describe, expect, it } from 'vitest';
import { check, code, doc, editorWith, expectDoc, inlineCode, p, paste, press, quote, type Case } from '../testing';
import { setCodeDefaults } from '../extensions/code';

describe('code blocks', () => {
	const cases: Case[] = [
		['Enter: a new line', doc(code('a<>b')), 'Enter', doc(code('a\n<>b'))],
		['Enter at the start: a new line', doc(code('<>ab')), 'Enter', doc(code('\n<>ab'))],
		['Enter at the end: a new line, not a new block', doc(code('ab<>')), 'Enter', doc(code('ab\n<>'))],
		['Enter on an empty last line: another line (no way out by Enter)', doc(code('ab\n<>')), 'Enter', doc(code('ab\n\n<>'))],
		['Shift+Enter carries the text after the caret into the new paragraph', doc(code('a<>b'), p('z')), 'Shift-Enter', doc(code('a'), p('<>b'), p('z'))],
		['Shift+Enter at the end: leaves into an empty paragraph under it', doc(code('ab<>'), p('z')), 'Shift-Enter', doc(code('ab'), p('<>'), p('z'))],
		['Mod+Enter: leaves into a paragraph under it', doc(code('ab<>')), 'Mod-Enter', doc(code('ab'), p('<>'))],
		['Backspace in an empty block: a paragraph', doc(code('<>')), 'Backspace', doc(p('<>'))],
		['Backspace at the start of code with text: a paragraph, as in Notion', doc(p('x'), code('<>ab')), 'Backspace', doc(p('x'), p('<>ab'))],
		['Mod+Alt+0 makes it a paragraph', doc(code('ab<>')), 'Mod-Alt-0', doc(p('ab<>'))],
		['mark keys do nothing', doc(code('<a>ab<b>')), 'Mod-i', doc(code('<a>ab<b>'))],
		['in a quote, Enter: a new line', doc(quote(code('a<>'))), 'Enter', doc(quote(code('a\n<>')))],
	];
	it.each(cases)('%s', check);

	it('Backspace mid-text is left to the browser (its deletion needs a real browser: Playwright)', () => {
		expect(press(editorWith(doc(code('ab<>c'))), 'Backspace')).toBe(false);
	});
	it.todo('Enter twice on an empty last line leaves the block (decide: Notion keeps you in)');
});

// Tab and Shift+Tab indent and outdent lines, with the app's tab size.
describe('Tab in a code block', () => {
	const cases: Case[] = [
		['inserts two spaces at the caret', doc(code('a<>b')), 'Tab', doc(code('a  <>b'))],
		['over a selection, indents every line it touches, the selection on the same text', doc(code('<a>one\ntwo<b>\nthree')), 'Tab', doc(code('  <a>one\n  two<b>\nthree'))],
		['a selection inside one line indents that line', doc(code('x\no<a>n<b>e')), 'Tab', doc(code('x\n  o<a>n<b>e'))],
		['a selection ending at a line’s start leaves that line out', doc(code('<a>one\n<b>two')), 'Tab', doc(code('  <a>one\n<b>two'))],
		['in a quote, indents the code (not the quote)', doc(quote(code('a<>'))), 'Tab', doc(quote(code('a  <>')))],
		['in code at a depth, indents the code, not the block', doc(p('x'), code('<>a')), 'Tab', doc(p('x'), code('  <>a'))],
	];
	it.each(cases)('%s', check);

	it('is taken, so focus stays in the block', () => {
		expect(press(editorWith(doc(code('<>a'))), 'Tab')).toBe(true);
	});
	it('takes the app’s tab size', () => {
		const view = editorWith(doc(code('a<>')), { editor: { codeBlocks: { tabSize: 4 } } });
		press(view, 'Tab');
		expectDoc(view, doc(code('a    <>')));
		setCodeDefaults(view, { tabSize: 2 });
		press(view, 'Tab');
		expectDoc(view, doc(code('a      <>')));
	});
	it('with Tab indentation off, isn’t taken: focus moves on, as in a paragraph', () => {
		const view = editorWith(doc(code('<>a')), { editor: { codeBlocks: { tabIndent: false } } });
		expect(press(view, 'Tab')).toBe(false);
		expect(press(view, 'Shift-Tab')).toBe(false);
		expectDoc(view, doc(code('<>a')));
	});
	it('isn’t taken by a selection that leaves the block', () => {
		const view = editorWith(doc(code('<a>a'), p('b<b>')));
		press(view, 'Tab');
		expect(view.state.doc.firstChild!.textContent).toBe('a');
	});
	it('is one undo step per press', () => {
		const view = editorWith(doc(code('a<>')));
		press(view, 'Tab');
		press(view, 'Tab');
		press(view, 'Mod-z');
		expectDoc(view, doc(code('a  <>')));
	});
});

describe('Shift+Tab in a code block', () => {
	const cases: Case[] = [
		['takes one indent unit off the caret’s line', doc(code('    a<>')), 'Shift-Tab', doc(code('  a<>'))],
		['takes a tab off', doc(code('\ta<>')), 'Shift-Tab', doc(code('a<>'))],
		['takes what spaces there are, up to the unit', doc(code(' a<>')), 'Shift-Tab', doc(code('a<>'))],
		['outdents every selected line, the selection on the same text', doc(code('<a>  one\n two<b>\n  three')), 'Shift-Tab', doc(code('<a>one\ntwo<b>\n  three'))],
		['changes nothing on a line with no indent', doc(code('a<>')), 'Shift-Tab', doc(code('a<>'))],
	];
	it.each(cases)('%s', check);

	it('is taken even with nothing to outdent, so focus stays', () => {
		expect(press(editorWith(doc(code('a<>'))), 'Shift-Tab')).toBe(true);
	});
});

describe('pasting into a code block', () => {
	it('turns tabs into the indent unit', () => {
		const view = editorWith(doc(code('<>')));
		paste(view, { text: 'if (a) {\n\tb()\n}' });
		expect(view.state.doc.firstChild!.textContent).toBe('if (a) {\n  b()\n}');
	});
	it('with the app’s tab size', () => {
		const view = editorWith(doc(code('<>')), { editor: { codeBlocks: { tabSize: 4 } } });
		paste(view, { text: '\tb()' });
		expect(view.state.doc.firstChild!.textContent).toBe('    b()');
	});
	it('keeps tabs in a Makefile, where they mean something', () => {
		const view = editorWith(doc(code('<>')));
		view.dispatch(view.state.tr.setNodeAttribute(0, 'language', 'makefile'));
		paste(view, { text: 'all:\n\tmake it' });
		expect(view.state.doc.firstChild!.textContent).toBe('all:\n\tmake it');
	});
});

// Code is never spell-checked or autocorrected.
describe('no spell check in code', () => {
	it('on a code block', () => {
		const pre = editorWith(doc(code('<>constt x'))).dom.querySelector('pre')!;
		expect(pre.getAttribute('spellcheck')).toBe('false');
		expect(pre.getAttribute('autocorrect')).toBe('off');
		expect(pre.getAttribute('autocapitalize')).toBe('off');
	});
	it('on inline code', () => {
		const el = editorWith(doc(p('a ', inlineCode('fooo'), '<>'))).dom.querySelector('p code')!;
		expect(el.getAttribute('spellcheck')).toBe('false');
		expect(el.getAttribute('autocorrect')).toBe('off');
	});
});
