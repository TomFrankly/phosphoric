// How changes group into undo steps (steps.ts), below the key-by-key rows in
// behaviour/marks.test.ts: labels, joined steps, pastes, appended changes and pauses.
import { undoDepth } from 'prosemirror-history';
import { Plugin, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { doc, editorWith, expectDoc, h1, p, paste, press, type } from '../../testing';
import { pageEditorExtensions } from '../../index';
import { atomic, atomicLabel, endStep, isTyping, joinStep, stepLabel } from '.';
import type { Extension } from '../../core/extension';

describe('undo steps', () => {
	it('an atomic change is one step, apart from the typing either side', () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'ab');
		view.dispatch(atomic(view.state.tr.insertText('X'), 'Insert X'));
		type(view, 'cd');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('abX<>')));
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>')));
	});

	it('atomic keeps its label for the undo list', () => {
		const view = editorWith(doc(p('<>')));
		const tr = atomic(view.state.tr.insertText('X'), 'Insert X');
		expect(atomicLabel(tr)).toBe('Insert X');
	});

	it('a joined change goes into the step before it: the / menu pick and its /query', () => {
		const view = editorWith(doc(p('ab<>')));
		press(view, 'Enter');
		type(view, '/he');
		view.dispatch(joinStep(view.state.tr.delete(5, 8)));
		view.dispatch(joinStep(view.state.tr.setBlockType(5, 5, view.state.schema.nodes.heading, { level: 1 })));
		expectDoc(view, doc(p('ab'), h1('<>')));
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab'), p('<>')));
	});

	it('a typed / starts a step', () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'ab/c');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>')));
	});

	it('a paste is a step of its own', () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'ab');
		paste(view, { text: 'cd' });
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>')));
	});

	it('a change a plugin appends rides with the change it follows', () => {
		let appended = 0;
		const appender = new Plugin({
			appendTransaction: (trs, _old, state) => {
				if (!trs.some((t) => t.docChanged) || state.doc.textContent !== 'ab') return null;
				appended++;
				return state.tr.insertText('!', state.doc.content.size - 1);
			},
		});
		const view = editorWith(doc(p('<>')), { extensions: [...pageEditorExtensions, { name: 'appender', plugins: () => [appender] }] });
		type(view, 'ab');
		expect(appended).toBe(1);
		expect(undoDepth(view.state)).toBe(1);
		press(view, 'Mod-z');
		expectDoc(view, doc(p('<>')));
	});

	it('a pause still ends a step (prosemirror-history’s 500ms)', () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'ab');
		const tr = view.state.tr.insertText('cd');
		tr.time = Date.now() + 1000;
		view.dispatch(tr);
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>')));
	});

	it('after a pause the 10 characters count from the pause', () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'abcde');
		const tr = view.state.tr.insertText(' fghi');
		tr.time = Date.now() + 1000;
		view.dispatch(tr);
		type(view, 'jk');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('abcde<>')));
	});

	it('moving the caret elsewhere and typing starts a step', () => {
		const view = editorWith(doc(p('ab<>'), p('xy')));
		type(view, 'c');
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
		type(view, 'z');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('abc'), p('xy<>')));
	});
});

describe('commands, pastes and drops as one step', () => {
	// A command that makes its change in two transactions, as a menu row that removes, then inserts.
	const twice: Extension = {
		name: 'twice',
		commands: () => ({
			'test.twice': {
				label: 'Twice',
				run: (state, dispatch, view) => {
					if (!dispatch || !view) return !dispatch;
					dispatch(state.tr.insertText('X'));
					view.dispatch(view.state.tr.insertText('Y'));
					return true;
				},
			},
		}),
		keys: () => ({ 'Mod-Alt-t': { run: 'test.twice' } }),
	};

	it('a named command’s changes are one step, apart from the typing before it, named for it', () => {
		const labels: (string | undefined)[] = [];
		const view = editorWith(doc(p('<>')), {
			extensions: [...pageEditorExtensions, twice],
			editor: { ontransaction: (tr) => tr.docChanged && labels.push(stepLabel(tr)) },
		});
		type(view, 'ab');
		press(view, 'Mod-Alt-t');
		expectDoc(view, doc(p('abXY<>')));
		expect(labels.slice(-2)).toEqual(['Twice', 'Twice']);
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>')));
	});

	it('a paste over a selection (a delete, then the blocks) is one step', () => {
		const view = editorWith(doc(p('ab'), p('c<a>de<b>f')));
		paste(view, { text: '# x\n\ny' });
		expect(view.state.doc.childCount).toBeGreaterThan(2);
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab'), p('c<a>de<b>f')));
	});

	it('endStep: what’s typed next is a step of its own (the page hidden)', () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'ab');
		view.dispatch(endStep(view.state.tr));
		type(view, 'cd');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>')));
	});

	it('a typed @ starts a step, so a mention picked from its menu joins only the @query', () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'ab@c');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>')));
	});
});

describe('the caret after an undo', () => {
	it('goes back to where it was before the command, even after it moved on', () => {
		const view = editorWith(doc(p('ab<a>cd<b>ef'), p('gh')));
		press(view, 'Mod-b');
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<a>cd<b>ef'), p('gh')));
	});

	it('goes back to where the typing step started', () => {
		const view = editorWith(doc(p('ab<>'), p('gh')));
		type(view, 'xyz');
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
		press(view, 'Mod-z');
		expectDoc(view, doc(p('ab<>'), p('gh')));
	});
});

describe('loading a document', () => {
	it('never scrolls: no scroll-into-view on mount or on loadDoc', async () => {
		const { loadDoc } = await import('../../presets/page-editor');
		let asked = 0;
		const watch: Extension = { name: 'watch', plugins: () => [{ plugin: new Plugin({ props: { handleScrollToSelection: () => (asked++, true) } }), priority: 2000 }] };
		const view = editorWith(doc(p('one'), p('two<>')), { extensions: [...pageEditorExtensions, watch] });
		asked = 0;
		loadDoc(view, doc(p('three'), p('four')).node as never);
		view.updateState(view.state);
		expect(asked).toBe(0);
		expect(view.state.doc.textContent).toBe('threefour');
	});
});

describe('isTyping', () => {
	it('is true for text typed or deleted in one block, false for anything that changes blocks', () => {
		const view = editorWith(doc(p('ab<>'), p('cd')));
		const { state } = view;
		expect(isTyping(state.tr.insertText('x'))).toBe(true);
		expect(isTyping(state.tr.delete(1, 2))).toBe(true);
		expect(isTyping(state.tr.split(2))).toBe(false);
		expect(isTyping(state.tr.delete(2, 6))).toBe(false);
		expect(isTyping(state.tr.addMark(1, 3, state.schema.marks.strong.create()))).toBe(false);
		expect(isTyping(state.tr.setBlockType(1, 1, state.schema.nodes.heading, { level: 1 }))).toBe(false);
	});
});
