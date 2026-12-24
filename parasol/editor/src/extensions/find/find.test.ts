// Find and replace: matches across marks, stepping round, Replace keeping the marks, Replace
// All as one undo step, ⌘F only with a bar, ⌘G from the page selecting the match.
import { undo } from 'prosemirror-history';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it, vi } from 'vitest';
import { writeMarkdown } from '../../markdown';
import { pageEditorExtensions } from '../../presets/page-editor';
import { doc, editorWith, em, keyTaken, p, press, strong, type } from '../../testing';
import { clearSearch, find, findMatches, findState, registerFindBar, replaceAll, replaceCurrent, setSearch, stepMatch } from '.';

const extensions = [...pageEditorExtensions, find];
const md = (view: EditorView) => writeMarkdown(view.state.doc).trim();
const text = (view: EditorView) => findState(view.state).matches.map((m) => view.state.doc.textBetween(m.from, m.to));
const selected = (view: EditorView) => view.state.doc.textBetween(view.state.selection.from, view.state.selection.to);

describe('find and replace', () => {
	it('finds every match, ignoring case unless asked', () => {
		const view = editorWith(doc(p('<>Cat cat CAT'), p('concatenate')), { extensions });
		setSearch(view, 'cat', false);
		expect(text(view)).toEqual(['Cat', 'cat', 'CAT', 'cat']);
		setSearch(view, 'cat', true);
		expect(text(view)).toEqual(['cat', 'cat']);
	});

	it('finds a word that crosses a mark (half bold)', () => {
		const view = editorWith(doc(p('<>half', strong('bold'), ' and ', em('it'), 'alic')), { extensions });
		setSearch(view, 'halfbold', false);
		expect(text(view)).toEqual(['halfbold']);
		setSearch(view, 'italic', false);
		expect(text(view)).toEqual(['italic']);
	});

	it('never matches across two blocks', () => {
		expect(findMatches(editorWith(doc(p('ab'), p('cd')), { extensions }).state.doc, 'bc')).toEqual([]);
	});

	it('starts at the first match after the caret and steps round both ways', () => {
		const view = editorWith(doc(p('a one'), p('a two<>'), p('a three')), { extensions });
		setSearch(view, 'a', false);
		expect(findState(view.state).index).toBe(2);
		stepMatch(view, 1);
		expect(findState(view.state).index).toBe(0);
		stepMatch(view, -1);
		expect(findState(view.state).index).toBe(2);
	});

	it('keeps the matches up to date as the page changes', () => {
		const view = editorWith(doc(p('dog<>')), { extensions });
		setSearch(view, 'dog', false);
		type(view, ' dog');
		expect(text(view)).toEqual(['dog', 'dog']);
	});

	it('costs nothing while nothing is searched for', () => {
		const view = editorWith(doc(p('dog<>')), { extensions });
		const before = findState(view.state);
		type(view, ' dog');
		expect(findState(view.state)).toBe(before);
	});

	it('replaces the current match in its marks, then goes on to the next', () => {
		const view = editorWith(doc(p('<>', strong('old'), ' and old')), { extensions });
		setSearch(view, 'old', false);
		replaceCurrent(view, 'new');
		expect(md(view)).toBe('**new** and old');
		expect(text(view)).toEqual(['old']);
		expect(findState(view.state).index).toBe(0);
	});

	it('replaces all as one undo step', () => {
		const view = editorWith(doc(p('<>a cat, a cat'), p('cat')), { extensions });
		setSearch(view, 'cat', false);
		expect(replaceAll(view, 'dog')).toBe(3);
		expect(md(view)).toBe('a dog, a dog\n\ndog');
		undo(view.state, view.dispatch);
		expect(md(view)).toBe('a cat, a cat\n\ncat');
	});

	it('leaves the current match selected when it ends', () => {
		const view = editorWith(doc(p('<>one two one')), { extensions });
		setSearch(view, 'one', false);
		stepMatch(view, 1);
		clearSearch(view, true);
		expect(findState(view.state).matches).toEqual([]);
		expect(view.state.selection.from).toBe(9);
		expect(selected(view)).toBe('one');
	});

	it('lets ⌘F go on to the browser without a find bar, and opens the bar when there is one', () => {
		const view = editorWith(doc(p('<>one')), { extensions });
		expect(keyTaken(view, 'Mod-f')).toBe(false);
		const open = vi.fn();
		const stop = registerFindBar(view, { open, shown: () => true });
		expect(press(view, 'Mod-f')).toBe(true);
		expect(open).toHaveBeenCalledWith(view);
		stop();
		expect(keyTaken(view, 'Mod-f')).toBe(false);
	});

	it('steps with ⌘G and ⇧⌘G from the page while the bar shows, selecting the match', () => {
		const view = editorWith(doc(p('<>one two one two')), { extensions });
		let shown = false;
		registerFindBar(view, { open: () => {}, shown: () => shown });
		setSearch(view, 'two', false);
		expect(keyTaken(view, 'Mod-g')).toBe(false);
		shown = true;
		press(view, 'Mod-g');
		expect(findState(view.state).index).toBe(1);
		expect(view.state.selection.from).toBe(13);
		expect(selected(view)).toBe('two');
		press(view, 'Shift-Mod-g');
		expect(findState(view.state).index).toBe(0);
		expect(view.state.selection).toBeInstanceOf(TextSelection);
		expect(selected(view)).toBe('two');
		expect(view.state.selection.from).toBe(5);
	});
});
