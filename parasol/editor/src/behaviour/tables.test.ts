/**
 * Tables: the schema (cells hold paragraphs, the table is one block), the `/` menu's
 * Table, the keys (Tab, Enter, Mod+Enter, Up and Down along a column and into the table,
 * Backspace and Delete at a cell's edges), the row and column menus' commands, each one undo step,
 * Markdown, and the pastes (Markdown, HTML, tabs, lined-up columns, pipe rows, into a cell). The
 * grips themselves, the menu and the sideways scroll are apps/catalog's and a real browser's.
 */
import { TextSelection } from 'prosemirror-state';
import { CellSelection } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { commandsOf } from '../core/runtime';
import { axisSelection, textTable } from '../extensions/table';
import { fromMarkdown, writeMarkdown } from '../markdown';
import { blockAt } from '../model/blocks';
import { schema } from '../presets/page';
import { doc, dump, dumpDoc, editorWith, expectDoc, p, paste, press, strong, table, td, th, toggle, tr, type } from '../testing';

const cmd = (view: EditorView, name: string) => commandsOf(view.state).get(name)!.run(view.state, view.dispatch, view);
/** jsdom lays nothing out: every caret is at its line's top and bottom. */
const laidOut = (view: EditorView) => {
	view.endOfTextblock = () => true;
	return view;
};
const grid = () => table(tr(th('A'), th('B')), tr(td('1'), td('2')));
/** Selects row or column `index` of the first table, as its grip does. */
const gripSelect = (view: EditorView, axis: 'row' | 'column', index: number) => {
	let pos = -1;
	view.state.doc.descendants((n, at) => {
		if (pos < 0 && n.type.name === 'table') pos = at;
		return pos < 0;
	});
	view.dispatch(axisSelection(view.state, pos, axis, index)!);
};

describe('the schema', () => {
	it('holds paragraphs in cells and a header row of th', () => {
		const t = doc(grid()).node.child(0);
		expect(t.child(0).child(0).type.name).toBe('table_header');
		expect(t.child(1).child(0).child(0).type.name).toBe('paragraph');
		expect(schema.nodes.table_cell.spec.content).toBe('paragraph+');
	});

	it('is one block: the caret in a cell is in the table’s block', () => {
		const built = doc(p('x'), table(tr(td('a<>'))));
		const at = blockAt(built.node.resolve(built.tags['']));
		expect(at?.node.type.name).toBe('table');
	});

	it('is one block of a toggle, past its summary (toggle heads)', () => {
		const built = doc(toggle('More', p('x'), table(tr(td('a<>')))));
		const at = blockAt(built.node.resolve(built.tags['']));
		expect(at?.node.type.name).toBe('table');
		expect(at?.container.node.type.name).toBe('toggle');
		expect(at?.index).toBe(2);
	});

	it('refuses block rules in a cell, keeps inline ones', () => {
		const view = editorWith(doc(table(tr(td('<>')))));
		type(view, '# **b** ');
		expectDoc(view, doc(table(tr(td('# ', strong('b'), ' <>')))));
	});
});

describe('the / menu’s Table', () => {
	it('replaces an empty line with a 3 × 3 table, header row on, caret in the first cell', () => {
		const view = editorWith(doc(p('a'), p('<>')));
		cmd(view, 'table.insert');
		expectDoc(view, doc(p('a'), table(tr(th('<>'), th(''), th('')), tr(td(''), td(''), td('')), tr(td(''), td(''), td('')))));
	});

	it('goes after a line with text', () => {
		const view = editorWith(doc(p('a<>')));
		cmd(view, 'table.insert');
		expect(view.state.doc.child(0).textContent).toBe('a');
		expect(view.state.doc.child(1).type.name).toBe('table');
	});

	it('isn’t offered inside a table', () => {
		const view = editorWith(doc(table(tr(td('<>')))));
		expect(cmd(view, 'table.insert')).toBe(false);
	});
});

describe('keys', () => {
	it('Tab goes to the next cell, Shift+Tab back, selecting its text (as Google Sheets does)', () => {
		const view = editorWith(doc(table(tr(td('a<>'), td('b')))));
		press(view, 'Tab');
		expectDoc(view, doc(table(tr(td('a'), td('<a>b<b>')))));
		press(view, 'Shift-Tab');
		expectDoc(view, doc(table(tr(td('<a>a<b>'), td('b')))));
	});

	it('Tab in the last cell adds a row, with the column’s alignment', () => {
		const view = editorWith(doc(table(tr(td('center', 'a'), td('b<>')))));
		press(view, 'Tab');
		expectDoc(view, doc(table(tr(td('center', 'a'), td('b')), tr(td('center', '<>'), td('')))));
	});

	it('Enter goes to the cell below, and adds a row under the last', () => {
		const view = editorWith(doc(table(tr(td('a<>'), td('b')), tr(td('c'), td('d')))));
		press(view, 'Enter');
		expectDoc(view, doc(table(tr(td('a'), td('b')), tr(td('<>c'), td('d')))));
		press(view, 'Enter');
		expectDoc(view, doc(table(tr(td('a'), td('b')), tr(td('c'), td('d')), tr(td('<>'), td('')))));
	});

	it('Shift+Enter is a line break in the cell', () => {
		const view = editorWith(doc(table(tr(td('a<>')))));
		press(view, 'Shift-Enter');
		expect(view.state.doc.child(0).child(0).child(0).child(0).childCount).toBe(2);
	});

	it('Mod+Enter leaves for a new line under the table', () => {
		const view = editorWith(doc(table(tr(td('a<>')))));
		press(view, 'Mod-Enter');
		expectDoc(view, doc(table(tr(td('a'))), p('<>')));
	});

	it('Mod+Enter goes to the line under the table when there is one', () => {
		const view = editorWith(doc(table(tr(td('a<>'))), p('next')));
		press(view, 'Mod-Enter');
		expectDoc(view, doc(table(tr(td('a'))), p('<>next')));
	});

	it('Down and Up go straight along the column', () => {
		const view = laidOut(editorWith(doc(table(tr(td('a'), td('b<>')), tr(td('c'), td('d'))))));
		press(view, 'ArrowDown');
		expectDoc(view, doc(table(tr(td('a'), td('b')), tr(td('c'), td('<>d')))));
		press(view, 'ArrowUp');
		expectDoc(view, doc(table(tr(td('a'), td('<>b')), tr(td('c'), td('d')))));
	});

	it('Down off the bottom row goes on to the line under, Up off the top to the line above', () => {
		const view = laidOut(editorWith(doc(p('above'), table(tr(td('a<>'))), p('below'))));
		press(view, 'ArrowDown');
		expectDoc(view, doc(p('above'), table(tr(td('a'))), p('<>below')));
		press(view, 'ArrowUp');
		expectDoc(view, doc(p('above'), table(tr(td('<>a'))), p('below')));
		press(view, 'ArrowUp');
		expectDoc(view, doc(p('above<>'), table(tr(td('a'))), p('below')));
	});

	it('Down from the line above goes into the table’s first row', () => {
		const view = laidOut(editorWith(doc(p('x<>'), table(tr(td('a'), td('b'))))));
		press(view, 'ArrowDown');
		expectDoc(view, doc(p('x'), table(tr(td('<>a'), td('b')))));
	});

	it('Down inside a cell of two lines stays in the cell until its last', () => {
		const view = laidOut(editorWith(doc(table(tr(td(p('one<>'), p('two'))), tr(td('c'))))));
		expect(press(view, 'ArrowDown')).toBe(false);
	});

	it('Backspace at a cell’s start and Delete at its end leave the next cell alone', () => {
		const view = editorWith(doc(table(tr(td('a'), td('<>b')))));
		press(view, 'Backspace');
		expectDoc(view, doc(table(tr(td('a'), td('<>b')))));
		const view2 = editorWith(doc(table(tr(td('a<>'), td('b')))));
		press(view2, 'Delete');
		expectDoc(view2, doc(table(tr(td('a<>'), td('b')))));
	});
});

describe('the row and column menus', () => {
	const at = (row: number, col: number) => {
		const view = editorWith(doc(grid()));
		gripSelect(view, 'row', row);
		return { view, col };
	};

	it('selects the whole row or column, as a grip does', () => {
		const { view } = at(1, 0);
		expect(view.state.selection).toBeInstanceOf(CellSelection);
		expect(view.state.selection.ranges.length).toBe(2);
	});

	it('inserts a row above and below, the header row staying on top', () => {
		const { view } = at(0, 0);
		cmd(view, 'table.rowAbove');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th(''), th('')), tr(td('A'), td('B')), tr(td('1'), td('2')))).node));
		const v2 = at(1, 0).view;
		cmd(v2, 'table.rowBelow');
		expect(dumpDoc(v2.state.doc)).toBe(dumpDoc(doc(table(tr(th('A'), th('B')), tr(td('1'), td('2')), tr(td(''), td('')))).node));
	});

	it('duplicates a row, the copy a plain row', () => {
		const { view } = at(0, 0);
		cmd(view, 'table.duplicateRows');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th('A'), th('B')), tr(td('A'), td('B')), tr(td('1'), td('2')))).node));
	});

	it('deletes a row, but never the last one', () => {
		const { view } = at(1, 0);
		cmd(view, 'table.deleteRows');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th('A'), th('B')))).node));
		gripSelect(view, 'row', 0);
		expect(cmd(view, 'table.deleteRows')).toBe(false);
	});

	it('turns the header row off and on', () => {
		const view = editorWith(doc(grid()));
		gripSelect(view, 'row', 0);
		cmd(view, 'table.headerRow');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(td('A'), td('B')), tr(td('1'), td('2')))).node));
		cmd(view, 'table.headerRow');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(grid()).node));
	});

	it('inserts, duplicates and deletes columns', () => {
		const view = editorWith(doc(grid()));
		gripSelect(view, 'column', 1);
		cmd(view, 'table.columnRight');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th('A'), th('B'), th('')), tr(td('1'), td('2'), td('')))).node));
		gripSelect(view, 'column', 0);
		cmd(view, 'table.columnLeft');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th(''), th('A'), th('B'), th('')), tr(td(''), td('1'), td('2'), td('')))).node));
		gripSelect(view, 'column', 1);
		cmd(view, 'table.duplicateColumns');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th(''), th('A'), th('A'), th('B'), th('')), tr(td(''), td('1'), td('1'), td('2'), td('')))).node));
		gripSelect(view, 'column', 0);
		cmd(view, 'table.deleteColumns');
		expect(view.state.doc.child(0).child(0).childCount).toBe(4);
	});

	it('aligns a column, every cell in it', () => {
		const view = editorWith(doc(grid()));
		gripSelect(view, 'column', 1);
		cmd(view, 'table.alignRight');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th('A'), th('right', 'B')), tr(td('1'), td('right', '2')))).node));
		cmd(view, 'table.alignLeft');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(grid()).node));
	});

	it('clears a row’s cells', () => {
		const view = editorWith(doc(grid()));
		gripSelect(view, 'row', 1);
		cmd(view, 'table.clear');
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th('A'), th('B')), tr(td(''), td('')))).node));
	});
});

describe('undo', () => {
	it.each([
		['table.rowBelow', 'row', 1],
		['table.duplicateRows', 'row', 1],
		['table.deleteRows', 'row', 1],
		['table.headerRow', 'row', 0],
		['table.columnLeft', 'column', 0],
		['table.duplicateColumns', 'column', 0],
		['table.deleteColumns', 'column', 0],
		['table.alignCenter', 'column', 1],
		['table.clear', 'row', 1],
	] as const)('%s is one undo step', (name, axis, index) => {
		const view = editorWith(doc(p('x'), grid()));
		const before = dump(view, false);
		gripSelect(view, axis, index);
		expect(cmd(view, name)).toBe(true);
		expect(dump(view, false)).not.toBe(before);
		press(view, 'Mod-z');
		expect(dump(view, false)).toBe(before);
	});

	it('a row added by Tab is one undo step', () => {
		const view = editorWith(doc(table(tr(td('a<>')))));
		type(view, 'b');
		press(view, 'Tab');
		press(view, 'Mod-z');
		expect(dump(view, false)).toBe(dumpDoc(doc(table(tr(td('ab')))).node));
	});

	it('a new table is one undo step', () => {
		const view = editorWith(doc(p('<>')));
		cmd(view, 'table.insert');
		press(view, 'Mod-z');
		expect(dump(view, false)).toBe(dumpDoc(doc(p('')).node));
	});
});

describe('Markdown', () => {
	it('writes a table as a GFM pipe table, with each column’s alignment, and reads it back', () => {
		const built = doc(table(tr(th('Name'), th('center', 'Size')), tr(td(strong('Canvas')), td('center', '1080'))));
		const md = writeMarkdown(built.node);
		expect(md).toBe('| Name       | Size |\n| ---------- | :--: |\n| **Canvas** | 1080 |\n');
		expect(dumpDoc(fromMarkdown(md, schema))).toBe(dumpDoc(built.node));
	});

	it('writes a cell of two paragraphs as one line with a <br>', () => {
		const md = writeMarkdown(doc(table(tr(th('a')), tr(td(p('one'), p('two'))))).node);
		expect(md).toContain('| one<br>two |');
	});
});

describe('paste', () => {
	const t2 = () => table(tr(th('a'), th('b')), tr(td('1'), td('2')));
	it.each([
		['a Markdown table', { text: '| a | b |\n|---|---|\n| 1 | 2 |' }],
		['an HTML table', { html: '<table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>2</td></tr></table>', text: 'a\tb\n1\t2' }],
		['tab-separated rows', { text: 'a\tb\n1\t2' }],
		['pipe rows with no delimiter row', { text: '| a | b |\n| 1 | 2 |' }],
	])('%s on an empty line: a table', (_name, data) => {
		const view = editorWith(doc(p('<>')));
		paste(view, data);
		expect(dumpDoc(view.state.doc)).toContain(dumpDoc(doc(t2()).node));
	});

	it('columns lined up with spaces (Notion’s plain text): a table', () => {
		const view = editorWith(doc(p('<>')));
		paste(view, { text: 'Name    Size\nCanvas  1080\nCell    4' });
		expect(dumpDoc(view.state.doc)).toContain(dumpDoc(doc(table(tr(th('Name'), th('Size')), tr(td('Canvas'), td('1080')), tr(td('Cell'), td('4')))).node));
	});

	it('two sentences with a double space stay text', () => {
		expect(textTable('One.  Two.\nThree.  Four.', schema)).toBe(null);
	});

	it('an empty tab-separated cell stays a cell', () => {
		const t = textTable('a\t\tc\n1\t2\t3', schema)!;
		expect(t.child(0).childCount).toBe(3);
	});

	it('into a cell: a table in text fills the cells from the caret', () => {
		const view = editorWith(doc(table(tr(td('<>'), td('')), tr(td(''), td('')))));
		paste(view, { text: 'x\ty\nz\tw' });
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(td('x'), td('y')), tr(td('z'), td('w')))).node));
	});

	it('into a header row: the table keeps its header row', () => {
		const view = editorWith(doc(table(tr(th('<>'), th('')), tr(td(''), td('')))));
		paste(view, { text: 'x\ty\nz\tw' });
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(th('x'), th('y')), tr(td('z'), td('w')))).node));
	});

	it('into a cell: blocks land as paragraphs, never splitting the table', () => {
		const view = editorWith(doc(table(tr(td('a<>'), td('b')))));
		paste(view, { text: '# Title\n\n- one' });
		expect(view.state.doc.childCount).toBe(1);
		expect(dumpDoc(view.state.doc)).toBe(dumpDoc(doc(table(tr(td(p('aTitle'), p('one')), td('b')))).node));
	});

	it('the / menu is off in a cell, @ still on', () => {
		let slash: string | null = null;
		const view = editorWith(doc(p('<>'), table(tr(td('')))), { editor: { onmenus: (m) => void (slash = m.slash?.kind ?? null) } });
		view.focus();
		type(view, '/');
		expect(slash).toBe('block');
		view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(view.state.doc.child(0).nodeSize + 4))));
		type(view, '/');
		expect(slash).toBe(null);
		type(view, ' @');
		expect(slash).toBe('mention');
	});
});
