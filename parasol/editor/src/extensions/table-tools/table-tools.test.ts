/**
 * Table tools: moving rows and columns (the menus' Move items and a
 * dragged grip's drop), the one-time sort, the + strips' rows and columns, each one undo step with
 * the header row kept first, and the Markdown round trip after each. The drag itself is a real
 * browser's (apps/catalog part:tabletools); `dropAt` is its arithmetic.
 */
import { CellSelection } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { commandsOf } from '../../core/runtime';
import { fromMarkdown, toMarkdown } from '../../markdown';
import { pageEditorExtensions } from '../../presets/page-editor';
import { schema } from '../../presets/page';
import { editorWith, press } from '../../testing';
import { axisSelection } from '../table';
import { addColumnAtEnd, addRowAtEnd, dropAt, moveTo, tableTools } from '.';

const extensions = [...pageEditorExtensions, tableTools];
const TABLE = '| Name | Size |\n| --- | ---: |\n| pear | 10 |\n| **apple** | 2 |\n| Cherry |  |\n| banana | 2 |';

function editorOn(markdown = TABLE, exts = extensions): EditorView {
	return editorWith({ node: fromMarkdown(markdown, schema), tags: {} }, { extensions: exts });
}
/** The page's Markdown with the table's padding taken out, to compare by eye. */
const md = (v: EditorView) => squash(toMarkdown(v.state.doc));
const squash = (text: string) => text.replace(/ {2,}/g, ' ').replace(/-{3,}/g, '---');
const cmd = (v: EditorView, name: string) => commandsOf(v.state).get(name)?.run(v.state, v.dispatch, v) ?? 'missing';
const select = (v: EditorView, axis: 'row' | 'column', index: number) => v.dispatch(axisSelection(v.state, 0, axis, index)!);
/** The first column's text, row by row. */
const firstColumn = (v: EditorView) => {
	const out: string[] = [];
	v.state.doc.firstChild!.forEach((row) => void out.push(row.firstChild!.textContent));
	return out;
};
const roundTrips = (v: EditorView) => {
	const text = toMarkdown(v.state.doc);
	expect(toMarkdown(fromMarkdown(text, schema))).toBe(text);
};

describe('the option', () => {
	it('adds its commands only when asked', () => {
		expect(cmd(editorOn(TABLE, pageEditorExtensions), 'table.sortAsc')).toBe('missing');
		expect(commandsOf(editorOn().state).has('table.moveRowUp')).toBe(true);
	});
});

describe('moving', () => {
	it('Move down and Move up move the selected row, which stays selected', () => {
		const v = editorOn();
		select(v, 'row', 1);
		expect(cmd(v, 'table.moveRowDown')).toBe(true);
		expect(firstColumn(v)).toEqual(['Name', 'apple', 'pear', 'Cherry', 'banana']);
		expect(v.state.selection).toBeInstanceOf(CellSelection);
		expect(cmd(v, 'table.moveRowDown')).toBe(true);
		expect(firstColumn(v)).toEqual(['Name', 'apple', 'Cherry', 'pear', 'banana']);
		roundTrips(v);
	});

	it('the last row doesn’t move down; a row moved to the top becomes the header row', () => {
		const v = editorOn();
		select(v, 'row', 4);
		expect(cmd(v, 'table.moveRowDown')).toBe(false);
		select(v, 'row', 1);
		expect(cmd(v, 'table.moveRowUp')).toBe(true);
		const t = v.state.doc.firstChild!;
		expect(t.child(0).child(0).type.name).toBe('table_header');
		expect(t.child(1).child(0).type.name).toBe('table_cell');
		expect(md(v).split('\n').slice(0, 3)).toEqual(['| pear | 10 |', '| --- | ---: |', '| Name | Size |']);
	});

	it('columns move with their alignment and formatting', () => {
		const v = editorOn();
		select(v, 'column', 0);
		expect(cmd(v, 'table.moveColumnRight')).toBe(true);
		expect(md(v).split('\n').slice(0, 4)).toEqual(['| Size | Name |', '| ---: | --- |', '| 10 | pear |', '| 2 | **apple** |']);
		roundTrips(v);
	});

	it('a drop moves a row to its place in one undo step', () => {
		const v = editorOn();
		expect(moveTo(0, 'row', 4, 1)(v.state, v.dispatch)).toBe(true);
		expect(firstColumn(v)).toEqual(['Name', 'banana', 'pear', 'apple', 'Cherry']);
		press(v, 'Mod-z');
		expect(md(v)).toBe(squash(TABLE));
	});

	it('a table with merged cells is left as it is', () => {
		const v = editorWith({ node: schema.nodeFromJSON({ type: 'doc', content: [{ type: 'table', content: [
			{ type: 'table_row', content: [{ type: 'table_header', attrs: { colspan: 2 }, content: [{ type: 'paragraph' }] }] },
			{ type: 'table_row', content: [{ type: 'table_cell', content: [{ type: 'paragraph' }] }, { type: 'table_cell', content: [{ type: 'paragraph' }] }] },
		] }] }), tags: {} }, { extensions });
		expect(moveTo(0, 'row', 1, 0)(v.state, v.dispatch)).toBe(false);
	});
});

describe('dropAt: where a dragged row lands', () => {
	const rows = [0, 1, 2, 3].map((i) => ({ start: i * 10, end: i * 10 + 10 }));
	it('past the middle of the next row it moves after it; above its own middle it stays', () => {
		expect(dropAt(rows, 1, 12)).toEqual({ to: 1, slot: 1 });
		expect(dropAt(rows, 1, 26)).toEqual({ to: 2, slot: 3 });
		expect(dropAt(rows, 1, 2)).toEqual({ to: 0, slot: 0 });
		expect(dropAt(rows, 1, 99)).toEqual({ to: 3, slot: 4 });
	});
});

describe('sorting', () => {
	it('A → Z: a locale sort, numbers as numbers, empty cells last, the header row first', () => {
		const v = editorOn();
		select(v, 'column', 0);
		expect(cmd(v, 'table.sortAsc')).toBe(true);
		expect(firstColumn(v)).toEqual(['Name', 'apple', 'banana', 'Cherry', 'pear']);
		expect(md(v)).toContain('| **apple** | 2 |');
		roundTrips(v);
		select(v, 'column', 1);
		expect(cmd(v, 'table.sortAsc')).toBe(true);
		// 2, 2 (in the order they were), 10, then the empty one.
		expect(firstColumn(v)).toEqual(['Name', 'apple', 'banana', 'pear', 'Cherry']);
	});

	it('Z → A, and a sort that changes nothing is no step', () => {
		const v = editorOn();
		select(v, 'column', 0);
		cmd(v, 'table.sortDesc');
		expect(firstColumn(v)).toEqual(['Name', 'pear', 'Cherry', 'banana', 'apple']);
		expect(cmd(v, 'table.sortDesc')).toBe(false);
		press(v, 'Mod-z');
		expect(md(v)).toBe(squash(TABLE));
	});

	it('without a header row, every row sorts', () => {
		const v = editorOn();
		select(v, 'row', 0);
		cmd(v, 'table.headerRow');
		select(v, 'column', 0);
		cmd(v, 'table.sortAsc');
		expect(firstColumn(v)).toEqual(['apple', 'banana', 'Cherry', 'Name', 'pear']);
	});
});

describe('the + strips', () => {
	it('add a row under the last and a column after the last, the caret in the new cell', () => {
		const v = editorOn('| A | B |\n| --- | :-: |\n| 1 | 2 |');
		expect(addRowAtEnd(0)(v.state, v.dispatch)).toBe(true);
		expect(md(v)).toBe('| A | B |\n| --- | :-: |\n| 1 | 2 |\n| | |');
		expect(v.state.selection.$from.node(-1).type.name).toBe('table_cell');
		expect(addColumnAtEnd(0)(v.state, v.dispatch)).toBe(true);
		expect(md(v)).toBe('| A | B | |\n| --- | :-: | --- |\n| 1 | 2 | |\n| | | |');
		expect(v.state.selection.$from.node(-1).type.name).toBe('table_header');
		roundTrips(v);
	});

	it('are drawn on a page with the option, and a table keeps room under it', () => {
		const v = editorOn();
		expect(v.dom.classList.contains('pm-table-tools')).toBe(true);
		expect(v.dom.parentElement!.querySelector('[data-testid=table-add-row]')).not.toBeNull();
		expect(editorOn(TABLE, pageEditorExtensions).dom.classList.contains('pm-table-tools')).toBe(false);
	});
});
