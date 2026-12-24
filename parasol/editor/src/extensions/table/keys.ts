/**
 * Moving around a table from the keyboard. Tab and Shift+Tab go cell to cell (Tab in the last
 * cell adds a row), Enter goes to the cell below (a new row under the last), Mod+Enter leaves for
 * the line under the table. Up and Down go straight along a column, from the top or bottom line
 * of a cell, and into a table from the line above or below it (at the column under the caret,
 * where it can be measured). Backspace at a cell's start and Delete at its end do nothing, so a
 * key held down never pulls the next cell's text in.
 *
 * Up and Down move along the column (`TableMap.nextCell`, `Selection.near` with bias 1). Leaving
 * the table at its top or bottom goes on to the block there instead of stopping, and the column
 * entered from outside is the one under the caret.
 */
import type { ResolvedPos } from 'prosemirror-model';
import { Selection, TextSelection, type Command, type EditorState } from 'prosemirror-state';
import { CellSelection, goToNextCell, isInTable, nextCell, selectedRect, selectionCell, TableMap } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';
import { depthOf, keepDepth } from '../../model/depth';
import { addAlignedRow, caretInCell } from './commands';
import { tableAround, type TableAt } from './model';
import { isCell, isTable } from './schema';

/** Tab: the next cell, or a new row from the last one. */
export const nextCellOrRow: Command = (state, dispatch) => {
	if (!isInTable(state)) return false;
	if (goToNextCell(1)(state, dispatch)) return true;
	if (dispatch) {
		const rect = selectedRect(state);
		const tr = addAlignedRow(state.tr, rect, rect.map.height);
		dispatch(caretInCell(tr, rect.tableStart - 1, rect.map.height, 0).scrollIntoView());
	}
	return true;
};

/** Shift+Tab: the cell before; in the first cell, nothing (focus doesn't leave mid-table). */
export const previousCell: Command = (state, dispatch) => isInTable(state) && (goToNextCell(-1)(state, dispatch) || true);

/** Enter: the cell below, or a new row under the last. */
export const cellBelow: Command = (state, dispatch) => {
	if (!isInTable(state) || state.selection instanceof CellSelection) return false;
	const $below = nextCell(selectionCell(state), 'vert', 1);
	if (dispatch) {
		if ($below) dispatch(state.tr.setSelection(Selection.near(state.doc.resolve($below.pos + 1), 1)).scrollIntoView());
		else {
			const rect = selectedRect(state);
			const tr = addAlignedRow(state.tr, rect, rect.map.height);
			dispatch(caretInCell(tr, rect.tableStart - 1, rect.map.height, rect.left).scrollIntoView());
		}
	}
	return true;
};

/** Mod+Enter: out of the table, onto the line under it (a new one, at the table's depth, if the block there holds no text). */
export const leaveTable: Command = (state, dispatch) => {
	const table = tableAround(state.selection.$head);
	if (!table) return false;
	if (dispatch) {
		const after = table.pos + table.node.nodeSize;
		const next = state.doc.resolve(after).nodeAfter;
		const tr = state.tr;
		const { paragraph } = state.schema.nodes;
		if (!next?.isTextblock) tr.insert(after, paragraph.create(keepDepth(paragraph, depthOf(table.node))));
		dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
	}
	return true;
};

/** The cell around `$pos` and its index in its table, or null. */
function cellAround($pos: ResolvedPos): { depth: number; first: boolean; last: boolean } | null {
	for (let d = $pos.depth; d > 0; d--) {
		if (!isCell($pos.node(d))) continue;
		// The caret's text block is the cell's first or last (a cell holds paragraphs).
		return { depth: d, first: $pos.index(d) === 0, last: $pos.index(d) === $pos.node(d).childCount - 1 };
	}
	return null;
}

/** The column of the table whose cell spans `x` on screen, or null when nothing is laid out. */
function columnAt(view: EditorView, table: TableAt, x: number): number | null {
	const map = TableMap.get(table.node);
	for (let col = 0; col < map.width; col++) {
		const dom = view.nodeDOM(table.start + map.map[col]);
		if (!(dom instanceof HTMLElement)) continue;
		const r = dom.getBoundingClientRect();
		if (!r.width) return null;
		if (x >= r.left && x < r.right) return col;
	}
	return null;
}

/** The table right above (`dir` -1) or below (1) the caret's text block, through the ends of the containers it is in. */
function tableNextTo(state: EditorState, dir: -1 | 1): TableAt | null {
	const { $head } = state.selection;
	let pos = dir > 0 ? $head.after() : $head.before();
	for (;;) {
		const $p = state.doc.resolve(pos);
		const node = dir > 0 ? $p.nodeAfter : $p.nodeBefore;
		if (node) return isTable(node) ? { node, pos: dir > 0 ? pos : pos - node.nodeSize, start: (dir > 0 ? pos : pos - node.nodeSize) + 1, depth: $p.depth + 1 } : null;
		if ($p.depth === 0) return null;
		pos = dir > 0 ? $p.after() : $p.before();
	}
}

/** Up (-1) or Down (1): along the column inside a table, into one from the line next to it. */
export const verticalArrow = (dir: -1 | 1): Command =>
	function alongColumn(state, dispatch, view) {
		if (!view) return false;
		const edge = dir < 0 ? 'up' : 'down';
		const sel = state.selection;
		const table = tableAround(sel.$head);
		if (!table) {
			// Into a table from the line above or below it.
			if (!(sel instanceof TextSelection) || !sel.empty || !sel.$head.parent.isTextblock || !view.endOfTextblock(edge)) return false;
			const next = tableNextTo(state, dir);
			if (!next) return false;
			const map = TableMap.get(next.node);
			let x: number | null = null;
			try {
				x = columnAt(view, next, view.coordsAtPos(sel.head).left);
			} catch {
				/* nothing laid out */
			}
			const row = dir > 0 ? 0 : map.height - 1;
			const col = x ?? (dir > 0 ? 0 : map.width - 1);
			if (dispatch) dispatch(state.tr.setSelection(Selection.near(state.doc.resolve(next.start + map.map[row * map.width + col] + 1), 1)).scrollIntoView());
			return true;
		}
		if (!(sel instanceof CellSelection)) {
			const cell = cellAround(sel.$head);
			if (!cell || !(dir < 0 ? cell.first : cell.last) || !view.endOfTextblock(edge)) return false;
		}
		const map = TableMap.get(table.node);
		const $cell = sel instanceof CellSelection ? sel.$headCell : selectionCell(state);
		const below = map.nextCell($cell.pos - table.start, 'vert', dir);
		let target: Selection;
		if (below !== null) target = Selection.near(state.doc.resolve(table.start + below + 1), 1);
		else {
			// Off the table's top or bottom: on to the block there, if there is one to go to.
			const out = dir < 0 ? table.pos : table.pos + table.node.nodeSize;
			target = Selection.near(state.doc.resolve(out), dir);
			const inside = target.from > table.pos && target.to < table.pos + table.node.nodeSize;
			if (inside) return sel instanceof CellSelection;
		}
		if (dispatch) dispatch(state.tr.setSelection(target).scrollIntoView());
		return true;
	};

/** Backspace at a cell's start, Delete at its end: nothing (the next cell's text stays where it is). */
export const stayInCell = (dir: -1 | 1): Command =>
	function keepCellEdge(state) {
		const sel = state.selection;
		if (!(sel instanceof TextSelection) || !sel.empty) return false;
		const cell = cellAround(sel.$head);
		if (!cell) return false;
		const $h = sel.$head;
		return dir < 0 ? cell.first && $h.parentOffset === 0 : cell.last && $h.parentOffset === $h.parent.content.size;
	};
