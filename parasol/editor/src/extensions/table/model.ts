/**
 * Where a table is and what it holds, for the commands, keys and grips: the table around a
 * position, a cell's start, and the header row kept as a property of the table (the first row's
 * cells are headers or not, whatever rows are added, moved or deleted, since Markdown's header is
 * always its first row).
 */
import type { Node, ResolvedPos } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import { TableMap } from 'prosemirror-tables';
import { isTable } from './schema';

/** A table where it is: the node, where it starts (`pos`), where its rows start (`start`), its depth. */
export type TableAt = { node: Node; pos: number; start: number; depth: number };

/** The innermost table holding `$pos`, or null. */
export function tableAround($pos: ResolvedPos): TableAt | null {
	for (let d = $pos.depth; d > 0; d--) {
		const node = $pos.node(d);
		if (isTable(node)) return { node, pos: $pos.before(d), start: $pos.start(d), depth: d };
	}
	return null;
}

/** Where the cell at `row`, `col` of the table starting at `pos` starts (the cell node's position). */
export function cellPos(doc: Node, tablePos: number, row: number, col: number): number {
	const table = doc.nodeAt(tablePos)!;
	return tablePos + 1 + TableMap.get(table).positionAt(row, col, table);
}

/**
 * Makes the first row of the table at `tablePos` a header row when `header`, and every other cell
 * a plain cell, keeping their attributes (alignment, spans) and content.
 */
export function keepHeader(tr: Transaction, tablePos: number, header: boolean): Transaction {
	const table = tr.doc.nodeAt(tablePos);
	if (!table || !isTable(table)) return tr;
	const { table_header: th, table_cell: td } = tr.doc.type.schema.nodes;
	let pos = tablePos + 1;
	table.forEach((row, _o, r) => {
		let at = pos + 1;
		row.forEach((cell) => {
			const want = header && r === 0 ? th : td;
			if (cell.type !== want) tr.setNodeMarkup(at, want, cell.attrs);
			at += cell.nodeSize;
		});
		pos += row.nodeSize;
	});
	return tr;
}
