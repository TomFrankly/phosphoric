// Block selection from the keyboard and the grip and Notion's block keys: Escape
// selects the caret's block, Shift+↑ ↓ past a block's edge and a third ⌘A select blocks; with
// blocks selected Tab, ⌘D, ⌘⌥0–8, ⌘⇧↑ ↓ and ⌘Enter act on all of them and they stay selected.
// The grip's click goes through `gripSelection`. Box select's own keys are in box-select.test.ts.
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { gripSelection, hasBlockSelection, selectBlocks, selectedBlocks } from '../index';
import { bullet, doc, dump, dumpTagged, editorWith, h1, p, press, todo } from '../testing';

/** Each block's start, by child index. */
const starts = (v: EditorView) => {
	const out: number[] = [];
	v.state.doc.forEach((_n, pos) => out.push(pos));
	return out;
};
/** The selected blocks as child indices. */
const selected = (v: EditorView) => selectedBlocks(v.state).map((pos) => v.state.doc.resolve(pos).index(0));
const select = (v: EditorView, ...indices: number[]) => selectBlocks(v, indices.map((i) => starts(v)[i]));
/** The document without its selection, to compare blocks alone. */
const blocks = (v: EditorView) => dump(v).split('\n').map((l) => l.replace(/<[a-z]*>/g, ''));
const shape = (...nodes: Parameters<typeof doc>) => dumpTagged(doc(...nodes)).split('\n').map((l) => l.replace(/<[a-z]*>/g, ''));

describe('Escape', () => {
	it('selects the block holding the caret, with its nested rows', () => {
		const v = editorWith(doc(p('a'), bullet('b<>'), bullet(1, 'c'), p('d')));
		expect(press(v, 'Escape')).toBe(true);
		expect(selected(v)).toEqual([1, 2]);
	});
	it('a second time lets the selection go', () => {
		const v = editorWith(doc(p('a<>'), p('b')));
		press(v, 'Escape', 2);
		expect(hasBlockSelection(v.state)).toBe(false);
	});
	it('stops there: nothing around the editor sees the Escape that selected (the guard)', () => {
		const v = editorWith(doc(p('a<>')));
		let seen = 0;
		v.dom.parentElement!.addEventListener('keydown', () => seen++);
		press(v, 'Escape');
		expect(seen).toBe(0);
	});
});

describe('Tab on selected blocks', () => {
	it('indents every selected row', () => {
		const v = editorWith(doc(bullet('a<>'), bullet('b'), bullet('c')));
		select(v, 1, 2);
		press(v, 'Tab');
		expect(blocks(v)).toEqual(shape(bullet('a'), bullet(1, 'b'), bullet(1, 'c')));
		expect(selected(v)).toEqual([1, 2]);
	});
	it('moves a selected row inside a selected row’s group once, with it', () => {
		const v = editorWith(doc(bullet('a<>'), bullet('b'), bullet(1, 'c')));
		select(v, 1, 2);
		press(v, 'Tab');
		expect(blocks(v)).toEqual(shape(bullet('a'), bullet(1, 'b'), bullet(2, 'c')));
	});
	it('moves none when one can’t go, and still takes the key', () => {
		const v = editorWith(doc(bullet('a<>'), bullet('b')));
		select(v, 0, 1);
		expect(press(v, 'Tab')).toBe(true);
		expect(blocks(v)).toEqual(shape(bullet('a'), bullet('b')));
		expect(hasBlockSelection(v.state)).toBe(true);
	});
	it('Shift+Tab outdents them', () => {
		const v = editorWith(doc(bullet('a<>'), bullet(1, 'b'), bullet(1, 'c')));
		select(v, 1, 2);
		press(v, 'Shift-Tab');
		expect(blocks(v)).toEqual(shape(bullet('a'), bullet('b'), bullet('c')));
	});
});

describe('Mod+D', () => {
	it('duplicates the selected blocks after them, the copies selected', () => {
		const v = editorWith(doc(p('a<>'), p('b'), p('c')));
		select(v, 0, 1);
		press(v, 'Mod-d');
		expect(blocks(v)).toEqual(shape(p('a'), p('b'), p('a'), p('b'), p('c')));
		expect(selected(v)).toEqual([2, 3]);
	});
	it('with no blocks selected, duplicates the caret’s block', () => {
		const v = editorWith(doc(p('a<>'), p('b')));
		press(v, 'Mod-d');
		expect(blocks(v)).toEqual(shape(p('a'), p('a'), p('b')));
	});
});

describe('Mod+Alt+0–8 on selected blocks', () => {
	it('turns them all and keeps them selected', () => {
		const v = editorWith(doc(p('a<>'), p('b'), p('c')));
		select(v, 0, 1);
		press(v, 'Mod-Alt-1');
		expect(blocks(v)).toEqual(shape(h1('a'), h1('b'), p('c')));
		expect(selected(v)).toEqual([0, 1]);
	});
	it('turns only the blocks at the first one’s depth; rows nested under them stay nested', () => {
		const v = editorWith(doc(bullet('a<>'), bullet(1, 'b'), bullet('c')));
		select(v, 0, 1, 2);
		press(v, 'Mod-Alt-0');
		expect(blocks(v)).toEqual(shape(p('a'), bullet(1, 'b'), p('c')));
	});
});

describe('moving selected blocks', () => {
	it('Mod+Shift+Down moves them, still selected', () => {
		const v = editorWith(doc(p('a<>'), p('b'), p('c')));
		select(v, 0, 1);
		press(v, 'Mod-Shift-ArrowDown');
		expect(blocks(v)).toEqual(shape(p('c'), p('a'), p('b')));
		expect(selected(v)).toEqual([1, 2]);
	});
	it('Mod+Shift+Up moves the caret’s block with no selection', () => {
		const v = editorWith(doc(p('a'), p('b<>')));
		press(v, 'Mod-Shift-ArrowUp');
		expect(blocks(v)).toEqual(shape(p('b'), p('a')));
	});
});

describe('Mod+Enter on selected blocks', () => {
	it('checks the to-dos among them', () => {
		const v = editorWith(doc(todo('a<>'), p('b'), todo('c')));
		select(v, 0, 1, 2);
		press(v, 'Mod-Enter');
		expect(blocks(v)).toEqual(shape(todo(true, 'a'), p('b'), todo(true, 'c')));
	});
});

describe('Mod+A with blocks selected', () => {
	it('selects every block', () => {
		const v = editorWith(doc(p('a<>'), p('b'), p('c')));
		select(v, 1);
		press(v, 'Mod-a');
		expect(selected(v)).toEqual([0, 1, 2]);
	});
});

describe('Shift+Up/Down past a block’s edge', () => {
	// jsdom lays nothing out, so the view can't say where a line is: the caret is on the edge line.
	const atEdge = (v: EditorView) => ((v.endOfTextblock = () => true), v);
	it('at the end of a block, Shift+Down selects it and the next block', () => {
		const v = atEdge(editorWith(doc(p('a'), p('b<>'), p('c'), p('d'))));
		expect(press(v, 'Shift-ArrowDown')).toBe(true);
		expect(selected(v)).toEqual([1, 2]);
	});
	it('a selection already across blocks becomes those blocks and the next', () => {
		const v = atEdge(editorWith(doc(p('a'), p('b<a>b'), p('c<b>c'), p('d'))));
		press(v, 'Shift-ArrowDown');
		expect(selected(v)).toEqual([1, 2, 3]);
	});
	it('Shift+Up at a block’s start selects it and the one above', () => {
		const v = atEdge(editorWith(doc(p('a'), p('<>b'))));
		press(v, 'Shift-ArrowUp');
		expect(selected(v)).toEqual([0, 1]);
	});
	it('inside a block’s text, selects text as usual', () => {
		const v = atEdge(editorWith(doc(p('a'), p('b<>b'))));
		press(v, 'Shift-ArrowDown');
		expect(hasBlockSelection(v.state)).toBe(false);
	});
});

describe('the grip’s click (gripSelection)', () => {
	it('selects its block', () => {
		const v = editorWith(doc(p('a<>'), p('b')));
		selectBlocks(v, gripSelection(v.state, starts(v)[1]));
		expect(selected(v)).toEqual([1]);
	});
	it('a click on a selected block keeps the selection', () => {
		const v = editorWith(doc(p('a<>'), p('b'), p('c')));
		select(v, 0, 1);
		selectBlocks(v, gripSelection(v.state, starts(v)[1]));
		expect(selected(v)).toEqual([0, 1]);
	});
	it('Shift+click extends the selection to the block', () => {
		const v = editorWith(doc(p('a<>'), p('b'), p('c'), p('d')));
		select(v, 1);
		selectBlocks(v, gripSelection(v.state, starts(v)[3], true));
		expect(selected(v)).toEqual([1, 2, 3]);
	});
	it('a text selection across blocks becomes those at the clicked block’s depth or deeper', () => {
		const v = editorWith(doc(bullet('a'), bullet(1, 'b'), bullet(2, 'c'), bullet(1, 'd'), p('e')));
		const at = starts(v);
		v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at[0] + 1, at[3] + 2)));
		selectBlocks(v, gripSelection(v.state, starts(v)[1]));
		expect(selected(v)).toEqual([1, 2, 3]);
	});
});
