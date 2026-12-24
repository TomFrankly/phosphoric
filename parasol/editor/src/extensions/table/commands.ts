/**
 * The table commands the `/` menu and the row and column menus run: a new table, rows and
 * columns inserted, duplicated and deleted, the header row, a column's alignment and clearing
 * cells. Each acts on the rows or columns the selection covers (a grip selects its whole row or
 * column first), and the extension names each one (index.ts), so each is one undo step.
 *
 * Cells hold paragraphs; the header row is the table's (kept
 * on the first row through inserts, duplicates and deletes: model.ts); a new table goes where the
 * caret's block is, in any container, at its depth; alignment sets the whole column; the caret
 * goes into what was added.
 */
import type { Node } from 'prosemirror-model';
import { Selection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { addColumnAfter, addColumnBefore, addRow, CellSelection, deleteCellSelection, deleteColumn, deleteRow, isInTable, selectedRect, TableMap, type TableRect } from 'prosemirror-tables';
import { blockAt } from '../../model/blocks';
import { depthOf, withDepth } from '../../model/depth';
import { createTable } from '../../markdown/nodes/table';
import { cellPos, keepHeader, tableAround } from './model';
import { hasHeaderRow, type CellAlign } from './schema';

/** The caret at the start of the cell at `row`, `col` of the table at `tablePos`. */
export function caretInCell(tr: Transaction, tablePos: number, row: number, col: number): Transaction {
	return tr.setSelection(Selection.near(tr.doc.resolve(cellPos(tr.doc, tablePos, row, col) + 1), 1));
}

/** A new table, `rows` by `cols` with a header row, in place of an empty line or after the caret's block, at its depth, the caret in its first cell. Not in a table. */
export const insertTable =
	(rows = 3, cols = 3): Command =>
	(state, dispatch) => {
		const { $from } = state.selection;
		const block = blockAt($from);
		if (!block || tableAround($from) || !state.schema.nodes.table) return false;
		if (dispatch) {
			const empty = block.node.isTextblock && block.node.content.size === 0;
			const from = empty ? block.pos : block.pos + block.node.nodeSize;
			const to = block.pos + block.node.nodeSize;
			const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, (): Node[] => []));
			const table = withDepth(createTable(state.schema, { header: true, cells }), depthOf(block.node));
			const tr = state.tr.replaceWith(from, to, table);
			dispatch(caretInCell(tr, from, 0, 0).scrollIntoView());
		}
		return true;
	};

/** Adds a row at index `row`; its cells take their column's alignment (from the row it copies). */
export function addAlignedRow(tr: Transaction, rect: TableRect, row: number): Transaction {
	addRow(tr, rect, row);
	const table = tr.doc.nodeAt(rect.tableStart - 1)!;
	const map = TableMap.get(table);
	const from = row === 0 ? 1 : row - 1;
	if (from >= map.height) return tr;
	for (let col = 0; col < map.width; col++) {
		const align = (table.nodeAt(map.map[from * map.width + col])?.attrs.align ?? null) as CellAlign;
		const pos = rect.tableStart + map.positionAt(row, col, table);
		const cell = tr.doc.nodeAt(pos);
		if (align && cell && cell.attrs.align !== align) tr.setNodeMarkup(pos, null, { ...cell.attrs, align });
	}
	return tr;
}

/** Runs `change` on the table the selection is in, then keeps its header row as it was. */
function inTable(change: (tr: Transaction, rect: TableRect, state: EditorState) => Transaction | false): Command {
	return (state, dispatch) => {
		if (!isInTable(state)) return false;
		const rect = selectedRect(state);
		const tablePos = rect.tableStart - 1;
		const header = hasHeaderRow(rect.table);
		const tr = change(state.tr, rect, state);
		if (!tr) return false;
		if (dispatch) dispatch(keepHeader(tr, tablePos, header).scrollIntoView());
		return true;
	};
}

/** A row above or below the selected rows, the caret in it. */
export const insertRow = (side: 'above' | 'below'): Command =>
	inTable((tr, rect) => {
		const row = side === 'above' ? rect.top : rect.bottom;
		addAlignedRow(tr, rect, row);
		return caretInCell(tr, rect.tableStart - 1, row, rect.left);
	});

/** A column left or right of the selected columns, the caret in its first cell. */
export const insertColumn = (side: 'left' | 'right'): Command =>
	inTable((_tr, rect, state) => {
		let out: Transaction | null = null;
		(side === 'left' ? addColumnBefore : addColumnAfter)(state, (t) => (out = t));
		if (!out) return false;
		const col = side === 'left' ? rect.left : rect.right;
		return caretInCell(out, rect.tableStart - 1, 0, col);
	});

/** The selected rows copied under them, as plain rows (a copy of the header row isn't one). */
export const duplicateRows: Command = inTable((tr, rect) => {
	const { table_cell } = tr.doc.type.schema.nodes;
	const rows: Node[] = [];
	let pos = rect.tableStart;
	for (let r = 0; r < rect.table.childCount; r++) {
		const row = rect.table.child(r);
		if (r >= rect.top && r < rect.bottom) {
			const cells: Node[] = [];
			row.forEach((cell) => void cells.push(table_cell.create(cell.attrs, cell.content)));
			rows.push(row.type.create(row.attrs, cells));
		}
		if (r < rect.bottom) pos += row.nodeSize;
	}
	tr.insert(pos, rows);
	return caretInCell(tr, rect.tableStart - 1, rect.bottom, rect.left);
});

/** The selected columns copied to their right. */
export const duplicateColumns: Command = inTable((tr, rect) => {
	const { map, table, tableStart } = rect;
	for (let row = 0; row < map.height; row++) {
		const copies: Node[] = [];
		for (let col = rect.left; col < rect.right; col++) {
			const cell = table.nodeAt(map.map[row * map.width + col])!;
			copies.push(cell.type.create(cell.attrs, cell.content));
		}
		const end = map.map[row * map.width + rect.right - 1];
		tr.insert(tr.mapping.map(tableStart + end + table.nodeAt(end)!.nodeSize), copies);
	}
	return caretInCell(tr, tableStart - 1, rect.top, rect.right);
});

/** Deletes the selected rows (not every row: delete the table for that). */
export const deleteRows: Command = inTable((_tr, rect, state) => {
	if (rect.bottom - rect.top >= rect.map.height) return false;
	let out: Transaction | null = null;
	deleteRow(state, (t) => (out = t));
	return out ?? false;
});

/** Deletes the selected columns (not every column). */
export const deleteColumns: Command = inTable((_tr, rect, state) => {
	if (rect.right - rect.left >= rect.map.width) return false;
	let out: Transaction | null = null;
	deleteColumn(state, (t) => (out = t));
	return out ?? false;
});

/** The table's first row as a header row, or not. */
export const toggleHeaderRow: Command = (state, dispatch) => {
	if (!isInTable(state)) return false;
	const rect = selectedRect(state);
	if (dispatch) dispatch(keepHeader(state.tr, rect.tableStart - 1, !hasHeaderRow(rect.table)));
	return true;
};

/** Every cell of the selected columns aligned so (left is no alignment, so Markdown stays plain). */
export const alignColumns = (align: CellAlign): Command =>
	inTable((tr, rect) => {
		const value = align === 'left' ? null : align;
		const seen = new Set<number>();
		for (let row = 0; row < rect.map.height; row++)
			for (let col = rect.left; col < rect.right; col++) {
				const at = rect.map.map[row * rect.map.width + col];
				if (seen.has(at)) continue;
				seen.add(at);
				const cell = rect.table.nodeAt(at)!;
				if (cell.attrs.align !== value) tr.setNodeMarkup(rect.tableStart + at, null, { ...cell.attrs, align: value });
			}
		return tr.docChanged ? tr : false;
	});

/** The alignment of the selection's first column ('left' when it has none). */
export function alignAt(state: EditorState): 'left' | 'center' | 'right' {
	if (!isInTable(state)) return 'left';
	const rect = selectedRect(state);
	return (rect.table.nodeAt(rect.map.map[rect.top * rect.map.width + rect.left])?.attrs.align ?? 'left') as 'left' | 'center' | 'right';
}

/** Empties the selected cells (a row or column a grip selected), keeping them. */
export const clearCells: Command = (state, dispatch) => state.selection instanceof CellSelection && deleteCellSelection(state, dispatch);

/** The selection as the whole row or column `index` of the table at `tablePos`. */
export function axisSelection(state: EditorState, tablePos: number, axis: 'row' | 'column', index: number): Transaction | null {
	const table = state.doc.nodeAt(tablePos);
	if (!table) return null;
	const map = TableMap.get(table);
	if (index >= (axis === 'row' ? map.height : map.width)) return null;
	const start = tablePos + 1;
	const first = axis === 'row' ? map.positionAt(index, 0, table) : map.positionAt(0, index, table);
	const last = axis === 'row' ? map.positionAt(index, map.width - 1, table) : map.positionAt(map.height - 1, index, table);
	const $a = state.doc.resolve(start + first);
	const $b = state.doc.resolve(start + last);
	return state.tr.setSelection(axis === 'row' ? CellSelection.rowSelection($a, $b) : CellSelection.colSelection($a, $b));
}
