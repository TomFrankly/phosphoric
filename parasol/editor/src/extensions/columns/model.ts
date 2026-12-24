/**
 * Columns as data: a `column_list` block holds two or more `column`s, each a container
 * of blocks (model/blocks.ts) with a `width`, a share of the list (a ratio: 1 and 1 are halves, 2
 * and 1 two thirds and a third). Pure helpers over ProseMirror nodes: making a list, where columns
 * may go (not inside a column unless the schema allows it), and putting dragged blocks beside a
 * block or a column. The normalizer (model/normalize.ts) does the rest by the specs' flags: a list
 * with one column left unwraps, a list inside a column unwraps.
 *
 * Notion's column lists are the model.
 */
import type { Node, ResolvedPos, Schema } from 'prosemirror-model';
import type { Transform } from 'prosemirror-transform';
import { depthOf, keepDepth, withDepth } from '../../model/depth';

export const COLUMN_LIST = 'column_list';
export const COLUMN = 'column';

export type Side = 'left' | 'right';

export const isColumnList = (node: Node | null | undefined): boolean => node?.type.name === COLUMN_LIST;
export const isColumn = (node: Node | null | undefined): boolean => node?.type.name === COLUMN;

/** True when the schema has columns. */
export const hasColumns = (schema: Schema): boolean => !!schema.nodes[COLUMN_LIST] && !!schema.nodes[COLUMN];

/** A column's share of its list (a ratio; 1 when unset or broken). */
export function widthOf(column: Node): number {
	const w = Number(column.attrs.width);
	return Number.isFinite(w) && w > 0 ? w : 1;
}

/** The widths of a list's columns. */
export const widthsOf = (list: Node): number[] => {
	const out: number[] = [];
	list.forEach((c) => out.push(widthOf(c)));
	return out;
};

/** True when every column has the same share (Markdown writes no widths then). */
export const evenWidths = (list: Node): boolean => {
	const w = widthsOf(list);
	return w.every((x) => Math.abs(x - w[0]) < 1e-6);
};

/** Blocks moved so the first sits at depth 0 (a column starts its own outline), the rest kept under it. */
export function fromTop(blocks: Node[]): Node[] {
	const shift = blocks.length ? depthOf(blocks[0]) : 0;
	return shift ? blocks.map((n) => withDepth(n, depthOf(n) - shift)) : blocks;
}

/** A column list of these columns (each a list of blocks; an empty one gets an empty paragraph), at `depth`. */
export function makeColumnList(schema: Schema, columns: Node[][], depth = 0, widths?: number[]): Node {
	const list = schema.nodes[COLUMN_LIST];
	const kids = columns.map((blocks, i) => schema.nodes[COLUMN].create(widths ? { width: widths[i] } : null, blocks.length ? fromTop(blocks) : [schema.nodes.paragraph.create()]));
	return list.create(keepDepth(list, depth), kids);
}

/**
 * True when a column list may go at `$pos`: not inside a node its spec says it unwraps inside
 * (a column, unless the host's columns nest).
 */
export function columnsAllowedAt($pos: ResolvedPos): boolean {
	const list = $pos.doc.type.schema.nodes[COLUMN_LIST];
	if (!list) return false;
	const banned = list.spec.unwrapInside ?? [];
	for (let d = $pos.depth; d > 0; d--) if (banned.includes($pos.node(d).type.name)) return false;
	return true;
}

/** True when these blocks may go into a column (a column list among them only when lists nest). */
export function blocksFitColumn(schema: Schema, nodes: Node[]): boolean {
	const list = schema.nodes[COLUMN_LIST];
	if (!list?.spec.unwrapInside?.includes(COLUMN)) return true;
	let fits = true;
	for (const n of nodes) {
		if (n.type === list) fits = false;
		n.descendants((d) => {
			if (d.type === list) fits = false;
			return fits && !d.isTextblock;
		});
	}
	return fits;
}

/**
 * Puts `nodes` beside the node at `at` in `tr.doc`, on `side`: beside a column, as a new column of
 * its list (an average share, so the others give up a little each); beside any other block, the
 * block and the nodes become a two-column list at the block's depth. Returns where the placed
 * blocks start.
 */
export function placeBeside(tr: Transform, nodes: Node[], at: number, side: Side): number[] {
	const { schema } = tr.doc.type;
	const target = tr.doc.nodeAt(at);
	if (!target || !nodes.length) return [];
	const blocks = fromTop(nodes);
	let first: number;
	if (isColumn(target)) {
		const list = tr.doc.resolve(at).parent;
		const widths = widthsOf(list);
		const width = widths.reduce((a, b) => a + b, 0) / widths.length;
		const column = schema.nodes[COLUMN].create({ width }, blocks);
		const pos = side === 'left' ? at : at + target.nodeSize;
		tr.insert(pos, column);
		first = pos + 1;
	} else {
		const list = makeColumnList(schema, side === 'left' ? [blocks, [target]] : [[target], blocks], depthOf(target));
		tr.replaceWith(at, at + target.nodeSize, list);
		first = side === 'left' ? at + 2 : at + 2 + list.firstChild!.nodeSize;
	}
	const starts: number[] = [];
	for (const n of blocks) starts.push(first), (first += n.nodeSize);
	return starts;
}
