/**
 * Table tools: drag a row or column by its grip
 * to move it (drag.ts), the + strips on a table's right and bottom edges to add a column or a row
 * (edges.ts), and in the row and column menus Move up / Move down, Move left / Move right and
 * Sort A → Z / Sort Z → A, a one-time sort of the rows by that column (commands.ts). Each change is
 * one undo step and keeps the header row first. Off by default (PageEditor's `tableTools`); it
 * changes the document only as editing does, so Markdown is the table's as ever (a GFM pipe table).
 *
 * Left out: copying a cell range as its own table, and moving or sorting a table with merged
 * cells (those commands do nothing there).
 */
import type { Extension } from '../../core/extension';
import { moveSelected, sortByColumn } from './commands';
import { tableDragPlugin } from './drag';
import { tableEdgesPlugin } from './edges';

export { addColumnAtEnd, addRowAtEnd, moveAxis, moveSelected, moveTo, plainGrid, sortByColumn } from './commands';
export { dropAt, tableDragKey, tableDragPlugin } from './drag';
export { tableEdgesKey, tableEdgesPlugin } from './edges';

export const tableTools: Extension = {
	name: 'table-tools',
	requires: ['table'],
	commands: () => ({
		'table.moveRowUp': { run: moveSelected('row', -1), label: 'Move row up' },
		'table.moveRowDown': { run: moveSelected('row', 1), label: 'Move row down' },
		'table.moveColumnLeft': { run: moveSelected('column', -1), label: 'Move column left' },
		'table.moveColumnRight': { run: moveSelected('column', 1), label: 'Move column right' },
		'table.sortAsc': { run: sortByColumn('asc'), label: 'Sort A → Z' },
		'table.sortDesc': { run: sortByColumn('desc'), label: 'Sort Z → A' },
	}),
	plugins: () => [
		// 440: beside the table's grips (views only; no keys or clicks of the page's).
		{ plugin: tableDragPlugin(), priority: 440 },
		{ plugin: tableEdgesPlugin(), priority: 440 },
	],
};
