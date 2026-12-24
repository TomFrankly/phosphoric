// IME composition: Japanese and Chinese input, the macOS accent popup, dead keys and
// Android's keyboard compose text before they commit it. Nothing may change the text mid-composition,
// the rules that wait for its end must work on text that is already in, and its updates are one
// undo step. Composition is simulated (testing/compose.ts); apps/catalog/tests/editor-ime.spec.ts
// drives Chromium's real IME events.
import { undoDepth } from 'prosemirror-history';
import { describe, expect, it } from 'vitest';
import { bullet, compose, composing, doc, editorWith, em, endComposition, expectDoc, h1, inlineCode, p, press, strong, type } from '../testing';

describe('input rules and composition', () => {
	it('no rule fires mid-composition', () => {
		const view = editorWith(doc(p('<>')));
		composing(view, ['#', '# ']);
		expectDoc(view, doc(p('# <>')));
	});

	it('a rule whose text a composition ends with fires when it ends', async () => {
		const view = editorWith(doc(p('<>')));
		await compose(view, ['#', '# ']);
		expectDoc(view, doc(h1('<>')));
	});

	it('a list start from a composition', async () => {
		const view = editorWith(doc(p('<>')));
		await compose(view, ['-', '- ']);
		expectDoc(view, doc(bullet('<>')));
	});

	it('bold whose closing space comes with the composition (Chinese input)', async () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'a **');
		await compose(view, ['c', 'cu', '粗体', '粗体**', '粗体** ']);
		expectDoc(view, doc(p('a ', strong('粗体'), ' <>')));
	});

	it('inline code from a dead-key backtick (US International)', async () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'run `ls');
		await compose(view, ['`']);
		expectDoc(view, doc(p('run ', inlineCode('ls'), '<>')));
	});

	it('italic typed in Japanese, closed by a typed space', async () => {
		const view = editorWith(doc(p('<>')));
		type(view, '*');
		await compose(view, ['n', 'に', 'にh', 'にほ', 'にほん']);
		type(view, '* ');
		expectDoc(view, doc(p(em('にほん'), ' <>')));
	});

	it('a smart quote from a dead key', async () => {
		const view = editorWith(doc(p('say <>')));
		await compose(view, ['"']);
		expectDoc(view, doc(p('say “<>')));
	});

	it('marks and smart typing take text that arrives several characters at once (autocorrect, word commits)', () => {
		const view = editorWith(doc(p('a **b<>')));
		const { from, to } = view.state.selection;
		const taken = view.someProp('handleTextInput', (f) => f(view, from, to, '** ', () => view.state.tr.insertText('** ', from, to)));
		expect(taken).toBe(true);
		expectDoc(view, doc(p('a ', strong('b'), ' <>')));
	});

	it('Backspace right after a rule a composition fired takes it back', async () => {
		const view = editorWith(doc(p('<>')));
		await compose(view, ['#', '# ']);
		press(view, 'Backspace');
		expectDoc(view, doc(p('# <>')));
	});
});

describe('undo steps and composition', () => {
	it('a long composition is one step, never split mid-way', async () => {
		const view = editorWith(doc(p('ab<>')));
		const romaji = 'nihongonobunshou';
		const updates = [...romaji].map((_, i) => romaji.slice(0, i + 1));
		await compose(view, [...updates, '日本語の文章']);
		expectDoc(view, doc(p('ab日本語の文章<>')));
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>')));
	});

	it('a composition joins the typing before it, as typing does; a full step closes after it', async () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'ab');
		await compose(view, ['k', 'か', 'かn', 'かんじ', '漢字を書いて見ました']);
		type(view, 'cd');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab漢字を書いて見ました<>')));
		press(view, 'Mod-z');
		expectDoc(view, doc(p('<>')));
	});

	it('each composition update is not a step of its own', async () => {
		const view = editorWith(doc(p('<>')));
		await compose(view, ['a', 'á']);
		expect(undoDepth(view.state)).toBe(1);
	});

	it('the next composition can start a new step', async () => {
		const view = editorWith(doc(p('<>')));
		await compose(view, ['にほんごのぶんしょうです。']);
		await compose(view, ['か', 'かな']);
		press(view, 'Mod-z');
		expectDoc(view, doc(p('にほんごのぶんしょうです。<>')));
	});

	it('the end of a composition leaves the caret where it is', async () => {
		const view = editorWith(doc(p('<>x')));
		composing(view, ['a']);
		await endComposition(view);
		expectDoc(view, doc(p('a<>x')));
	});
});
