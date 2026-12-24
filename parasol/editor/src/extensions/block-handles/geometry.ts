/**
 * Measuring for the block grip: which block is under the pointer (in a quote, one of its lines),
 * where a block's first line is, which element scrolls, and which blocks are box-selected.
 *
 * A container block whose first line is its first block (a quote, a callout) shows the grip beside
 * that line as its own, as Notion does: the grip there acts on the whole quote, and its first block
 * has no grip of its own. Its later blocks get theirs at the same x, in the page's gutter left of
 * the quote's bar. A toggle's first line is its summary, already the toggle's; a column isn't a
 * block, so a column's blocks keep their own grips; list rows hold no blocks.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { docContainer, isBlockNode, isContainer, type Container } from '../../model/blocks';
import { drawnBlocks, firstWhere, type DrawnBlock } from '../../core/rects';
import { selectedBlocks } from '../box-select';

type Drawn = DrawnBlock;

/** Each measured list's drawn blocks (kept with the list, which core/rects.ts keeps per layout). */
const shown = new WeakMap<readonly (DrawnBlock | null)[], Drawn[]>();

/** A container's blocks as drawn (measured once per layout: core/rects.ts). */
function drawn(view: EditorView, c: Container): Drawn[] {
	const list = drawnBlocks(view, c);
	let out = shown.get(list);
	if (!out) shown.set(list, (out = list.filter((b): b is DrawnBlock => !!b)));
	return out;
}

/**
 * The block at `y` in a list of drawn blocks: the gap below a block counts as the block, so the grip
 * doesn't flicker between them. By binary search: the last block whose top is at or above
 * `y` (the first one also `slack` px above its top).
 */
function byY(list: Drawn[], y: number, slack: number): Drawn | null {
	let i = firstWhere(list, (b) => b.rect.top > y) - 1;
	if (i < 0) i = 0;
	if (!list[i]) return null;
	const next = list[i + 1]?.rect.top ?? list[i].rect.bottom;
	return y >= list[i].rect.top - (i === 0 ? slack : 0) && y < Math.max(list[i].rect.bottom, next) ? list[i] : null;
}

/** The containers inside a block: the block itself when it is one (a quote), or its children that are (a column list's columns). */
function containersIn(view: EditorView, pos: number): { c: Container; rect: DOMRect | null }[] {
	const node = view.state.doc.nodeAt(pos);
	if (!node || node.isTextblock || node.isLeaf) return [];
	const depth = view.state.doc.resolve(pos + 1).depth;
	if (isContainer(node)) return [{ c: { node, start: pos + 1, depth }, rect: null }];
	const out: { c: Container; rect: DOMRect | null }[] = [];
	node.forEach((child, offset) => {
		if (!isContainer(child)) return;
		const dom = view.nodeDOM(pos + 1 + offset);
		out.push({ c: { node: child, start: pos + 2 + offset, depth: depth + 1 }, rect: dom instanceof HTMLElement ? dom.getBoundingClientRect() : null });
	});
	return out;
}

/**
 * The container of a block's that the pointer is over: the block itself (a quote), or the
 * column whose blocks' grips start left of `x` (the gap before a column is its grips'), else the first.
 */
function containerUnder(inner: { c: Container; rect: DOMRect | null }[], x: number, reach: number) {
	let where = inner[0];
	for (const i of inner) if (!i.rect || x >= i.rect.left - reach) where = i;
	return where;
}

/** True for a container block whose first line is its own first block (a quote, a callout; not a toggle, whose summary comes first). */
export const ownsFirstLine = (node: PMNode | null | undefined): boolean => isBlockNode(node) && isContainer(node) && isBlockNode(node!.firstChild);

/**
 * The block a grip beside block `pos` acts on: the block, or, when it is the first block of a
 * container block that owns its first line (a quote), that container (and on outwards: a quote
 * that opens a quote).
 */
export function gripBlock(doc: PMNode, pos: number): number {
	if (pos < 0) return pos;
	for (;;) {
		const $pos = doc.resolve(pos);
		if ($pos.depth === 0 || $pos.index() !== 0 || !ownsFirstLine($pos.parent)) return pos;
		pos = $pos.before();
	}
}

/** Where the grip of block `pos` lines up: the outermost container block around it that owns its first line (its quote), else the block itself. */
export function gutterBlock(doc: PMNode, pos: number): number {
	const $pos = doc.resolve(pos);
	let out = pos;
	for (let d = $pos.depth; d > 0 && ownsFirstLine($pos.node(d)); d--) out = $pos.before(d);
	return out;
}

/**
 * Where the block under the pointer starts, or -1: the page's block at `y`, and inside a
 * container block the line at `y` there, once the pointer is right of where that line's grip would
 * be (`reach` px left of the line, or of the outermost quote for a quote's lines); left of it, the
 * container block itself. A quote's first line is the quote's (`gripBlock`).
 */
export function blockAtPoint(view: EditorView, x: number, y: number, reach: number): number {
	const { doc } = view.state;
	let hit = byY(drawn(view, docContainer(doc)), y, 4);
	// The left of the outermost quote the pointer is in, where its lines' grips go.
	let gutter: number | null = null;
	for (;;) {
		if (!hit) return -1;
		const owns = ownsFirstLine(doc.nodeAt(hit.pos));
		const inner = containersIn(view, hit.pos);
		const where = containerUnder(inner, x, reach);
		const line = where && byY(drawn(view, where.c), y, 0);
		if (owns) gutter ??= hit.rect.left;
		else gutter = null;
		if (!line || x < (gutter ?? line.rect.left) - reach) return gripBlock(doc, hit.pos);
		hit = line;
	}
}

/** Where the middle of a block's first line is, from its top. */
export function firstLineMiddle(dom: HTMLElement): number {
	// A quote's first line; a column list's first column's first line.
	const inside = dom.matches('.pm-columns') ? dom.firstElementChild?.firstElementChild : dom.matches('blockquote') ? dom.firstElementChild : null;
	const target = inside instanceof HTMLElement ? inside : dom;
	if (target.matches('img, video, iframe, hr, .ref-media')) return Math.min(dom.offsetHeight / 2, 14);
	const cs = getComputedStyle(target);
	const line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2 || 20;
	const above = target === dom ? 0 : target.getBoundingClientRect().top - dom.getBoundingClientRect().top;
	return above + (parseFloat(cs.paddingTop) || 0) + line / 2;
}

export function scrollerOf(el: HTMLElement): HTMLElement | null {
	for (let up = el.parentElement; up; up = up.parentElement) {
		const y = getComputedStyle(up).overflowY;
		if ((y === 'auto' || y === 'scroll') && up.scrollHeight > up.clientHeight) return up;
	}
	return null;
}

/** Where the box-selected blocks start. */
export const boxedBlocks = (view: EditorView): number[] => selectedBlocks(view.state);
