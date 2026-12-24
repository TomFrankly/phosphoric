/**
 * Tables: a `table` block of rows of cells, each cell holding paragraphs, made from
 * the `/` menu (Table) or by pasting a table (Markdown, HTML, tabs, lined-up columns). The table is
 * one block of its container: its grip drags it, box select selects it, Markdown writes it as a
 * GFM pipe table with each column's alignment (markdown/nodes/table.ts). Inside it,
 * prosemirror-tables does cell selection, copying and pasting cells, and keeping every row as
 * wide as the others; the keys are keys.ts's; over a cell, a grip on the table's left edge and one
 * on its top edge open the row and column menus (grips.ts, through menu.ts to the host's menu:
 * ui/TableMenu.svelte). A wide table scrolls sideways in its own box (scroll.ts).
 *
 * Left out (Markdown can't keep them, or they wait for a need): column widths, a header column,
 * merging cells from the UI (spans read and write), dragging rows and columns, sorting.
 */
import { tableEditing } from 'prosemirror-tables';
import type { Extension } from '../../core/extension';
import { tableMarkdown } from '../../markdown/nodes/table';
import { alignColumns, clearCells, deleteColumns, deleteRows, duplicateColumns, duplicateRows, insertColumn, insertRow, insertTable, toggleHeaderRow } from './commands';
import { tableGripsPlugin } from './grips';
import { cellBelow, leaveTable, nextCellOrRow, previousCell, stayInCell, verticalArrow } from './keys';
import { cellPaste, textTablePaste } from './paste';
import { tableNodes } from './schema';
import { tableScrollPlugin } from './scroll';

export { addAlignedRow, alignAt, alignColumns, axisSelection, caretInCell, clearCells, deleteColumns, deleteRows, duplicateColumns, duplicateRows, insertColumn, insertRow, insertTable, toggleHeaderRow } from './commands';
export { cellBelow, leaveTable, nextCellOrRow, previousCell, verticalArrow } from './keys';
export { connectTableMenu, menuHostOf, releaseTableMenu, type TableAxis, type TableMenuHost, type TableMenuRequest } from './menu';
export { cellPos, keepHeader, tableAround, type TableAt } from './model';
export { asParagraphs } from './paste';
export { hasHeaderRow, isCell, isHeaderRow, isTable, tableNodes, type CellAlign } from './schema';
export { textTable } from './text-tables';

export const table: Extension = {
	name: 'table',
	requires: ['paragraph'],
	nodes: tableNodes,
	markdown: tableMarkdown,
	commands: () => ({
		'table.insert': { run: insertTable(), label: 'Table' },
		'table.nextCell': { run: nextCellOrRow, label: 'Next cell', keys: ['Tab'], step: 'Add row' },
		'table.previousCell': { run: previousCell, label: 'Previous cell', keys: ['Shift-Tab'] },
		'table.cellBelow': { run: cellBelow, label: 'Cell below', keys: ['Enter'], step: 'Add row' },
		'table.leave': { run: leaveTable, label: 'Leave table', keys: ['Mod-Enter'] },
		'table.headerRow': { run: toggleHeaderRow, label: 'Header row' },
		'table.rowAbove': { run: insertRow('above'), label: 'Insert row above' },
		'table.rowBelow': { run: insertRow('below'), label: 'Insert row below' },
		'table.duplicateRows': { run: duplicateRows, label: 'Duplicate row' },
		'table.deleteRows': { run: deleteRows, label: 'Delete row' },
		'table.columnLeft': { run: insertColumn('left'), label: 'Insert column left' },
		'table.columnRight': { run: insertColumn('right'), label: 'Insert column right' },
		'table.duplicateColumns': { run: duplicateColumns, label: 'Duplicate column' },
		'table.deleteColumns': { run: deleteColumns, label: 'Delete column' },
		'table.alignLeft': { run: alignColumns('left'), label: 'Align left' },
		'table.alignCenter': { run: alignColumns('center'), label: 'Align center' },
		'table.alignRight': { run: alignColumns('right'), label: 'Align right' },
		'table.clear': { run: clearCells, label: 'Clear contents' },
	}),
	// 100: a table cell is a special block (ARCHITECTURE.md's bands), before lists, nesting and the base keymap.
	keys: () => ({
		Tab: { run: 'table.nextCell', priority: 100 },
		'Shift-Tab': { run: 'table.previousCell', priority: 100 },
		Enter: { run: 'table.cellBelow', priority: 100 },
		'Mod-Enter': { run: 'table.leave', priority: 100 },
		ArrowUp: { run: verticalArrow(-1), priority: 100 },
		ArrowDown: { run: verticalArrow(1), priority: 100 },
		Backspace: { run: stayInCell(-1), priority: 100 },
		Delete: { run: stayInCell(1), priority: 100 },
	}),
	slashItems: () => [{ id: 'table', group: 'Basic', icon: 'lucide:table', label: 'Table', hint: '', words: 'grid rows columns cells spreadsheet', aliases: ['tb'], run: insertTable(), fits: (s) => insertTable()(s) }],
	plugins: () => [
		// 440: the grips, beside the block grip (450) and the column handle (445); views only.
		{ plugin: tableGripsPlugin(), priority: 440 },
		{ plugin: tableScrollPlugin(), priority: 440 },
		// 90: under the keymap (100), so Tab, Enter and Up and Down are ours; it takes Left and Right
		// across cells, Shift+arrows (cell selection), the pointer's cell selection and fixing tables.
		{ plugin: tableEditing(), priority: 90 },
	],
	paste: () => [cellPaste, textTablePaste],
};
