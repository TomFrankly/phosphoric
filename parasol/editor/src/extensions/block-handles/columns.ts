/**
 * The grip drag across columns, the pointer side: which column of a list the pointer
 * is over (by x), the drop beside a column (its outer edges and the gaps between columns), the
 * drop beside a block (its left or right edge: a vertical line, and the two become columns), and
 * how far a block moved between two containers side by side, so its depth by x is measured from
 * the column it lands in. target.ts asks these before its own drop between blocks; the landing is
 * beside.ts.
 *
 * Zones, as Notion's: a block's right edge is its last EDGE px (a quarter of a narrow block); its
 * left edge is OUTSIDE px left of where its container's blocks start (past the grip, so a drag
 * started on the grip never begins in it). Between two columns, the gap left of the next column's
 * grips drops a column there.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { blockSet, blocksOf, type Container } from '../../model/blocks';
import { blocksFitColumn, columnsAllowedAt, hasColumns, isColumn, isColumnList, type Side } from '../columns';
import { besideInPlace } from './beside';
import { withGroups } from '../block-commands';
import type { DragPointer, DropSpot } from './target';

/** A block's right edge, in px from its right (at most a quarter of the block). */
const EDGE = 48;
/** How far left of a container's blocks the pointer goes to drop on their left edge. */
const OUTSIDE = 32;
/** Where the grips of a column's blocks sit, left of the column: not part of the gap before it. */
const GRIPS = 22;

const rectOf = (view: EditorView, pos: number): DOMRect | null => {
	const dom = view.nodeDOM(pos);
	return dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
};

/** The columns of the list at `pos`, as drawn. */
function columnsOf(view: EditorView, pos: number, list: PMNode): { c: Container; rect: DOMRect }[] {
	const depth = view.state.doc.resolve(pos + 1).depth;
	const out: { c: Container; rect: DOMRect }[] = [];
	list.forEach((child, offset) => {
		const rect = rectOf(view, pos + 1 + offset);
		if (rect) out.push({ c: { node: child, start: pos + 2 + offset, depth }, rect });
	});
	return out;
}

/** True when the columns sit side by side (not stacked on a narrow screen). */
const sideBySide = (cols: { rect: DOMRect }[]) => cols.length > 1 && cols[1].rect.left > cols[0].rect.left;

/** The dragged blocks' nodes, with the blocks nested under them. */
function draggedNodes(view: EditorView, set: number[]): PMNode[] {
	const found = blockSet(view.state.doc, set);
	if (!found) return [];
	return withGroups(found.container.node, found.indices).map((i) => found.container.node.child(i));
}

/** A spot beside a node, with a vertical line `x` from `top` to `bottom`; null when it would change nothing. */
function besideSpot(view: EditorView, set: number[], at: number, side: Side, x: number, top: number, bottom: number): DropSpot | null {
	const found = blockSet(view.state.doc, set);
	if (!found) return null;
	if (besideInPlace(view.state.doc, { c: found.container, set: withGroups(found.container.node, found.indices) }, { at, side })) return null;
	return { target: { at, depth: null, beside: side }, line: { top, left: x - 1, width: 2, height: bottom - top } };
}

/**
 * Over a column list (by y): a drop beside one of its columns when the pointer is on an outer
 * edge or in a gap (`spot`, null when that would change nothing), else the column under the
 * pointer to drop into. Null when the dragged blocks can't go into a column (a column list among
 * them): the list is then a block like any other.
 */
export function overColumns(view: EditorView, set: number[], pos: number, list: PMNode, pointer: DragPointer): { spot: DropSpot | null } | { column: Container } | null {
	const cols = columnsOf(view, pos, list);
	if (!cols.length || !blocksFitColumn(view.state.schema, draggedNodes(view, set))) return null;
	const { x, y } = pointer;
	if (!sideBySide(cols)) return { column: (cols.find((k) => y < k.rect.bottom) ?? cols[cols.length - 1]).c };
	const box = rectOf(view, pos)!;
	const spot = (k: number, side: Side, lineX: number) => ({ spot: besideSpot(view, set, cols[k].c.start - 1, side, lineX, box.top, box.bottom) });
	const first = cols[0].rect;
	if (x < first.left - OUTSIDE) return spot(0, 'left', first.left - OUTSIDE / 2);
	for (let k = 0; k < cols.length; k++) {
		const r = cols[k].rect;
		const next = cols[k + 1]?.rect;
		const edge = Math.min(EDGE, r.width / 4);
		const gapEnd = next ? next.left - GRIPS : Infinity;
		if (x >= r.right - edge && x < gapEnd) return spot(k, 'right', next ? (r.right + next.left) / 2 : r.right + OUTSIDE / 4);
	}
	let under = cols[0];
	for (const k of cols) if (x >= k.rect.left - GRIPS) under = k;
	return { column: under.c };
}

/**
 * On a block's left or right edge, in container `c` (not a column: a column's edges are
 * `overColumns`'), the block under the pointer and the dragged blocks become columns. Null
 * elsewhere, or where columns can't go.
 */
export function besideBlock(view: EditorView, set: number[], c: Container, pointer: DragPointer): DropSpot | null {
	const { doc, schema } = view.state;
	if (!hasColumns(schema) || isColumn(c.node) || !columnsAllowedAt(doc.resolve(c.start))) return null;
	const { x, y } = pointer;
	for (const b of blocksOf(c)) {
		const dom = view.nodeDOM(b.pos);
		if (!(dom instanceof HTMLElement)) continue;
		const r = dom.getBoundingClientRect();
		if (y < r.top || y >= r.bottom) continue;
		if (set.includes(b.pos) || isColumnList(b.node)) return null;
		if (!blocksFitColumn(schema, draggedNodes(view, set))) return null;
		const left = r.left - (parseFloat(getComputedStyle(dom).marginLeft) || 0);
		if (x >= r.right - Math.min(EDGE, r.width / 4)) return besideSpot(view, set, b.pos, 'right', r.right + 4, r.top, r.bottom);
		if (x < left - OUTSIDE) return besideSpot(view, set, b.pos, 'left', left - 6, r.top, r.bottom);
		return null;
	}
	return null;
}

/** Where a container's blocks start, in client x. */
function leftOf(view: EditorView, c: Container): number {
	const dom = c.depth === 0 ? view.dom : view.nodeDOM(c.start - 1);
	if (!(dom instanceof HTMLElement)) return 0;
	const cs = getComputedStyle(dom);
	return dom.getBoundingClientRect().left + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.borderLeftWidth) || 0);
}

/**
 * How far right the blocks of `to` start from those of `from`, when either is a column (a drag
 * from one column to the next moves far sideways without meaning to nest); 0 otherwise.
 */
export function columnShift(view: EditorView, from: Container, to: Container): number {
	if (from.start === to.start || (!isColumn(from.node) && !isColumn(to.node))) return 0;
	return leftOf(view, to) - leftOf(view, from);
}
