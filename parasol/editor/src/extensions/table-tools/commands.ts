/**
 * The table tools' commands: moving rows and columns, sorting the rows
 * by a column once, and adding a row or column at the table's end. Each rebuilds or extends the
 * table in one transaction, so each is one undo step, and keeps the header row the table's (its
 * first row, whatever moved there: extensions/table/model.ts `keepHeader`). Cells move whole, so
 * their formatting and alignment go with them.
 *
 * Moving and sorting need a plain grid: a table with merged cells (spans, read from HTML) is left
 * as it is.
 */
import type { Node } from 'prosemirror-model';
import type { Command, Transaction } from 'prosemirror-state';
import { addColumn, CellSelection, isInTable, selectedRect, TableMap, type TableRect } from 'prosemirror-tables';
import { addAlignedRow, caretInCell, hasHeaderRow, keepHeader, type TableAxis } from '../table';

/** Is every cell of the table one row by one column? */
export function plainGrid(table: Node): boolean {
	let plain = true;
	table.forEach((row) => row.forEach((cell) => void (plain &&= (cell.attrs.colspan ?? 1) === 1 && (cell.attrs.rowspan ?? 1) === 1)));
	return plain;
}

/** `list` with `count` items from `from` moved so they start at `to` (an index in the result). */
function moved<T>(list: readonly T[], from: number, count: number, to: number): T[] {
	const out = list.slice();
	const taken = out.splice(from, count);
	out.splice(to, 0, ...taken);
	return out;
}

/** Selects rows or columns `[from, from + count)` of the table at `tablePos` in `tr`. */
function selectAxis(tr: Transaction, tablePos: number, axis: TableAxis, from: number, count: number): Transaction {
	const table = tr.doc.nodeAt(tablePos)!;
	const map = TableMap.get(table);
	const start = tablePos + 1;
	const last = from + count - 1;
	const a = axis === 'row' ? map.positionAt(from, 0, table) : map.positionAt(0, from, table);
	const b = axis === 'row' ? map.positionAt(last, map.width - 1, table) : map.positionAt(map.height - 1, last, table);
	const $a = tr.doc.resolve(start + a);
	const $b = tr.doc.resolve(start + b);
	return tr.setSelection(axis === 'row' ? CellSelection.rowSelection($a, $b) : CellSelection.colSelection($a, $b));
}

/** In `tr`, puts this table in place of the one at `tablePos`, its header row as the old one's was. */
function replaceTable(tr: Transaction, tablePos: number, old: Node, rows: Node[]): Transaction {
	tr.replaceWith(tablePos, tablePos + old.nodeSize, old.type.create(old.attrs, rows));
	return keepHeader(tr, tablePos, hasHeaderRow(old));
}

/**
 * In `tr`, moves rows (or columns) `[from, from + count)` of the table at `tablePos` so they start
 * at `to`, and selects them there. False when nothing would move or the table has merged cells.
 */
export function moveAxis(tr: Transaction, tablePos: number, axis: TableAxis, from: number, to: number, count = 1): boolean {
	const table = tr.doc.nodeAt(tablePos);
	if (!table || !plainGrid(table)) return false;
	const size = axis === 'row' ? table.childCount : table.firstChild!.childCount;
	if (from < 0 || count < 1 || from + count > size || to < 0 || to + count > size || to === from) return false;
	const rows: Node[] = [];
	table.forEach((row) => void rows.push(row));
	const next =
		axis === 'row'
			? moved(rows, from, count, to)
			: rows.map((row) => {
					const cells: Node[] = [];
					row.forEach((c) => void cells.push(c));
					return row.type.create(row.attrs, moved(cells, from, count, to));
				});
	replaceTable(tr, tablePos, table, next);
	selectAxis(tr, tablePos, axis, to, count);
	return true;
}

/** Moves the selected rows up or down (`by` -1 or 1), or the selected columns left or right. */
export const moveSelected =
	(axis: TableAxis, by: -1 | 1): Command =>
	(state, dispatch) => {
		if (!isInTable(state)) return false;
		const rect = selectedRect(state);
		const from = axis === 'row' ? rect.top : rect.left;
		const count = axis === 'row' ? rect.bottom - rect.top : rect.right - rect.left;
		const tr = state.tr;
		if (!moveAxis(tr, rect.tableStart - 1, axis, from, from + by, count)) return false;
		if (dispatch) dispatch(tr.scrollIntoView());
		return true;
	};

/** Moves row (or column) `from` of the table at `tablePos` to `to`: what a dragged grip drops. */
export const moveTo =
	(tablePos: number, axis: TableAxis, from: number, to: number): Command =>
	(state, dispatch) => {
		const tr = state.tr;
		if (!moveAxis(tr, tablePos, axis, from, to)) return false;
		if (dispatch) dispatch(tr);
		return true;
	};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * Sorts the table's rows by the selected column's text, once, A → Z (`asc`) or Z → A: a locale
 * sort that reads numbers as numbers ("2" before "10"), empty cells last either way, equal ones in
 * the order they were. The header row stays first. False when the order wouldn't change.
 */
export const sortByColumn =
	(dir: 'asc' | 'desc'): Command =>
	(state, dispatch) => {
		if (!isInTable(state)) return false;
		const rect = selectedRect(state);
		const table = rect.table;
		if (!plainGrid(table)) return false;
		const col = rect.left;
		const rows: Node[] = [];
		table.forEach((row) => void rows.push(row));
		const head = hasHeaderRow(table) ? rows.slice(0, 1) : [];
		const body = rows.slice(head.length).map((row, i) => ({ row, i, text: row.child(col).textContent.trim() }));
		const sorted = body.slice().sort((a, b) => {
			if (!a.text !== !b.text) return a.text ? -1 : 1;
			const c = collator.compare(a.text, b.text);
			return (dir === 'asc' ? c : -c) || a.i - b.i;
		});
		if (sorted.every((r, i) => r.i === i)) return false;
		if (dispatch) {
			const tr = replaceTable(state.tr, rect.tableStart - 1, table, [...head, ...sorted.map((r) => r.row)]);
			dispatch(selectAxis(tr, rect.tableStart - 1, 'column', col, 1).scrollIntoView());
		}
		return true;
	};

/** The rect of the whole table at `tablePos`, as prosemirror-tables' commands take it. */
function wholeTable(doc: Node, tablePos: number): TableRect | null {
	const table = doc.nodeAt(tablePos);
	if (!table) return null;
	const map = TableMap.get(table);
	return { left: 0, top: 0, right: map.width, bottom: map.height, map, table, tableStart: tablePos + 1 };
}

/** A row under the last one of the table at `tablePos`, the caret in its first cell: the bottom edge's +. */
export const addRowAtEnd =
	(tablePos: number): Command =>
	(state, dispatch) => {
		const rect = wholeTable(state.doc, tablePos);
		if (!rect) return false;
		if (dispatch) {
			const tr = addAlignedRow(state.tr, rect, rect.map.height);
			dispatch(caretInCell(keepHeader(tr, tablePos, hasHeaderRow(rect.table)), tablePos, rect.map.height, 0).scrollIntoView());
		}
		return true;
	};

/** A column right of the last one of the table at `tablePos`, the caret in its first cell: the right edge's +. */
export const addColumnAtEnd =
	(tablePos: number): Command =>
	(state, dispatch) => {
		const rect = wholeTable(state.doc, tablePos);
		if (!rect) return false;
		if (dispatch) {
			const tr = addColumn(state.tr, rect, rect.map.width);
			dispatch(caretInCell(keepHeader(tr, tablePos, hasHeaderRow(rect.table)), tablePos, 0, rect.map.width).scrollIntoView());
		}
		return true;
	};
