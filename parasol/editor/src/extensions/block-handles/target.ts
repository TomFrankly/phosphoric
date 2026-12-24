/**
 * Where a grip drag would land, from the pointer: the gap between two blocks nearest
 * the pointer's y (between a container's blocks when the pointer is over one: a quote, a quote in
 * a quote; never a container into one of its own type), the list depth from
 * how far the pointer has moved sideways since the drag started (a row's indent per step, held
 * between the row below − 1 and the row above + 1), and where the drop line goes.
 *
 * The depth by x is measured against the page's own indent instead of a fixed 20px.
 */
import type { EditorView } from 'prosemirror-view';
import { drawnBlocks, type Box } from '../../core/rects';
import { blockSet, docContainer, isBlockNode, isContainer, nodesAt, posOf, type Container } from '../../model/blocks';
import { depthOf, nests } from '../../model/depth';
import { LIST_INDENT_REM } from '../list';
import { clampDepth, dropDepths, dropsInPlace, type DropTarget } from './drop';
import { isColumnList } from '../columns';
import { besideBlock, columnShift, overColumns } from './columns';

/** A landing place and its line, in client coordinates; a line with a `height` stands upright (a drop beside). */
export type DropSpot = { target: DropTarget; line: { top: number; left: number; width: number; height?: number } };

/** One list depth in pixels: the indent the rows are drawn with. */
export const depthStep = () => LIST_INDENT_REM * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

type Kid = { dom: HTMLElement; rect: Box };

/** The blocks of a container as drawn (measured once per layout: core/rects.ts). */
function kids(view: EditorView, c: Container): readonly (Kid | null)[] {
	return drawnBlocks(view, c);
}

/** The middle of an element, from the top of the window. */
const middleOf = (el: HTMLElement) => {
	const r = el.getBoundingClientRect();
	return r.top + r.height / 2;
};

/** The first child whose middle is below `y` (the gap above it), else the end. */
function gapAt(list: readonly (Kid | null)[], y: number): number {
	for (let i = 0; i < list.length; i++) {
		const k = list[i];
		if (k && y < k.rect.top + k.rect.height / 2) return i;
	}
	return list.length;
}

export interface DragPointer {
	x: number;
	y: number;
	/** How far the pointer has moved sideways since the drag started. */
	dx: number;
	/** Alt: a copy may land on the blocks' own place. */
	copy: boolean;
}

/** Where blocks `set` (their starts, with their nested blocks) would land under the pointer; null for nowhere. */
export function findDrop(view: EditorView, set: number[], pointer: DragPointer): DropSpot | null {
	const { doc } = view.state;
	const found = blockSet(doc, set);
	if (!found) return null;
	const types = new Set(nodesAt(doc, set).map((n) => n.type));
	let c = docContainer(doc);
	let list = kids(view, c);
	let index = gapAt(list, pointer.y);
	// Over a container block (not one being dragged, nor of a type being dragged): between its blocks.
	for (;;) {
		const over = list.findIndex((k) => k && pointer.y >= k.rect.top && pointer.y < k.rect.bottom);
		if (over < 0) break;
		const node = c.node.child(over);
		const pos = posOf(c, over);
		if (set.includes(pos) || types.has(node.type)) break;
		// Over a column list, a drop beside one of its columns or into the one under the pointer (columns.ts).
		const cols = isColumnList(node) ? overColumns(view, set, pos, node, pointer) : null;
		if (cols && 'spot' in cols) return cols.spot;
		if (!cols && !isContainer(node)) break;
		const inner: Container = cols && 'column' in cols ? cols.column : { node, start: pos + 1, depth: c.depth + 1 };
		const innerList = kids(view, inner);
		let j = gapAt(innerList, pointer.y);
		// Nothing drawn inside (a closed toggle): beside the container block, not in it.
		const first = innerList.findIndex(Boolean);
		if (first < 0) break;
		if (j <= first) {
			// Above a container's first block is before the container (a column's top is its own, but above its
			// first block's top); a toggle's summary (its head) is before it over its upper half, its first block's place below that.
			const head = isBlockNode(inner.node.firstChild) ? null : view.nodeDOM(inner.start);
			const before = cols ? pointer.y < innerList[first]!.rect.top : head instanceof HTMLElement ? pointer.y < middleOf(head) : true;
			if (before) {
				index = over;
				break;
			}
			j = first;
		}
		c = inner;
		list = innerList;
		index = j;
	}
	// On a block's left or right edge, beside it: the two become columns (columns.ts).
	const beside = besideBlock(view, set, c, pointer);
	if (beside) return beside;
	const at = posOf(c, index);
	const first = found.container.node.child(found.indices[0]);
	let depth: number | null = null;
	// Sideways from where the blocks' own container starts (a column beside it starts further right).
	const dx = pointer.dx - columnShift(view, found.container, c);
	if (nests(first)) depth = clampDepth(depthOf(first) + Math.round(dx / depthStep()), dropDepths(doc, set, at));
	const target: DropTarget = { at, depth };
	if (!pointer.copy && dropsInPlace(doc, set, target)) return null;
	const line = lineFor(list, index, depth);
	return line && { target, line };
}

/** The drop line: in the gap above child `index`, as far in as `depth` (or as the block beside it). */
function lineFor(list: readonly (Kid | null)[], index: number, depth: number | null): DropSpot['line'] | null {
	const below = list[index] ?? null;
	const above = list[index - 1] ?? null;
	const beside = below ?? above;
	if (!beside) return null;
	const top = below && above ? (above.rect.bottom + below.rect.top) / 2 : below ? below.rect.top - 2 : beside.rect.bottom + 2;
	// Where the container's blocks start: a block's left less its own indent.
	const base = beside.rect.left - (parseFloat(getComputedStyle(beside.dom).marginLeft) || 0);
	const left = depth === null ? beside.rect.left : base + depth * depthStep();
	const right = Math.max(...list.filter((k): k is Kid => !!k).map((k) => k.rect.right));
	return { top, left, width: Math.max(24, right - left) };
}
