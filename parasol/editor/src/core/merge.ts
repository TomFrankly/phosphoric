/**
 * Two versions of one page made one, for a page that changed somewhere else while someone was typing
 * here. `mergeDocs(base, mine, theirs)` compares both with the page they both started from, block by
 * block: what only one side changed comes from that side, blocks added on both sides are both kept,
 * and a block one side deleted and the other wrote in stays. Where both changed the same text, `mine`
 * stays in the page and the other version is in `conflicts`: whoever asks for the merge shows it.
 * Nothing either side wrote is ever in neither. `versions` are the page's earlier ones, all `known` here and those
 * `given` by the other side: both pages can be made of several (one block's newest words, not yet another's).
 *
 * Loaded once someone types (ui/PageEditor.svelte): a page only read doesn't fetch it.
 *
 * `@parasolui/editor/merge` for an app that syncs pages that aren't open in an editor. Read each page into the page
 * schema first, and keep what's in `conflicts` somewhere the person can get at it:
 *
 *   import { mergeDocs } from '@parasolui/editor/merge'
 *   import { docJSON, readDoc, schema } from '@parasolui/editor/schema'
 *
 *   const read = (page: unknown) => readDoc(schema, page).doc
 *   const { doc, conflicts } = mergeDocs(read(base), read(mine), read(theirs))
 *   save(docJSON(doc))
 */
import { Fragment, type Node } from 'prosemirror-model';
import { isEmptyDoc } from '../model/blocks';
import { findBlockById, withIds } from '../model/ids';
import { changedAttrs, pairBlocks, sameBlock, sameContent } from './reload';

/** A block changed on both sides: `mine` is in the merged page, `theirs` is only here. */
export type MergeConflict = { mine: Node; theirs: Node };

export function mergeDocs(base: Node, mine: Node, theirs: Node, versions: { known: readonly Node[]; given: readonly Node[] } = { known: [], given: [] }): { doc: Node; conflicts: MergeConflict[] } {
	const conflicts: MergeConflict[] = [];
	const isIn = (list: readonly Node[], y: Node) => list.some((v) => (y.attrs.id ? [findBlockById(v, y.attrs.id)?.node] : v.children).some((b) => b && sameBlock(b, y)));
	// A page typed in before its own content arrived: both sides wrote on nothing.
	const start = isEmptyDoc(base) ? base.copy(Fragment.empty) : base;
	const blocks = children(start, mine, theirs, conflicts, { mine: (x) => isIn(versions.given, x), theirs: (y) => isIn(versions.known, y) });
	const attrs = mergeAttrs(base, mine, theirs).attrs;
	// Each side can have deleted what the other left: a page still has a line to type in.
	return { doc: withIds(mine.type.createAndFill(attrs, blocks, mine.marks)!), conflicts };
}

/** A line without the spaces at its end. */
function trimmed(node: Node): Node {
	const last = node.lastChild;
	if (!node.isTextblock || !last?.isText) return node;
	const text = last.text!.trimEnd();
	return node.cut(0, node.content.size - (last.text!.length - text.length));
}

const list = (node: Node): Node[] => Array.from({ length: node.childCount }, (_, i) => node.child(i));

/** The block is an earlier version of itself, so this side hasn't changed it: it only hasn't got the newest yet. */
type Old = Record<'mine' | 'theirs', (block: Node) => boolean>;

/**
 * Which block of `side` each block of `base` is now, and the other way: the one it's paired with, or, for one
 * that moved, the one with its id. An id can end up on another block (each window names a copy itself), so
 * one that is already another's pair isn't it: taken for a moved block, it would be left out of the page.
 */
function matches(base: Node, side: Node, pairs: number[]): { now: (Node | undefined)[]; was: Map<Node, number> } {
	const now = pairs.map((j) => (j < 0 ? undefined : side.child(j)));
	const was = new Map(now.flatMap((n, k) => (n ? [[n, k] as const] : [])));
	const ids = new Map(list(side).flatMap((n) => (n.attrs.id && !was.has(n) ? [[n.attrs.id as string, n] as const] : [])));
	list(base).forEach((b, k) => {
		const n = now[k] ? undefined : ids.get(b.attrs.id);
		if (n) (now[k] = n), was.set(n, k);
	});
	return { now, was };
}

function children(base: Node, mine: Node, theirs: Node, conflicts: MergeConflict[], old: Old): Node[] {
	const m = pairBlocks(base, mine);
	const t = pairBlocks(base, theirs);
	const inMine = matches(base, mine, m);
	const inTheirs = matches(base, theirs, t);
	const paired = (pairs: number[], side: Node) => new Set(pairs.filter((j) => j >= 0).map((j) => side.child(j)));
	const inPlace = paired(m, mine);

	/** Both have the block `b` was: the one both sides' changes make. */
	const both = (b: Node, x: Node, y: Node): Node => {
		if (sameBlock(y, b) || sameBlock(x, y) || old.theirs(y)) return x;
		if (sameBlock(x, b) || old.mine(x)) return y;
		const one = x.type === y.type && x.type === b.type && !x.isLeaf ? inside(b, x, y) : null;
		if (one) return one;
		// Only the spaces at its end differ there: how the page is stored (Markdown keeps none), not an edit.
		if (sameBlock(trimmed(y), trimmed(b))) return x;
		conflicts.push({ mine: x, theirs: y });
		return x;
	};
	/** The same block changed in two ways that don't meet (its text here, its color there), or in different blocks it holds. */
	const inside = (b: Node, x: Node, y: Node): Node | null => {
		const { attrs, clash } = mergeAttrs(b, x, y);
		if (clash) return null;
		const its: MergeConflict[] = [];
		let content = x.content;
		if (sameContent(x, b)) content = y.content;
		else if (!sameContent(y, b) && !sameContent(x, y)) {
			if (x.isTextblock) return null;
			content = Fragment.from(children(b, x, y, its, old));
		}
		try {
			const node = x.type.create(attrs, content, x.marks);
			node.check();
			conflicts.push(...its);
			return node;
		} catch {
			return null;
		}
	};
	/** A block of `mine` as it ends up, when the other side has moved it: with that side's words, if only it changed them. */
	const settle = (x: Node): Node => {
		const k = inMine.was.get(x);
		const y = k === undefined ? undefined : inTheirs.now[k];
		return y ? both(base.child(k!), x, y) : x;
	};

	const out: Node[] = [];
	let i = 0;
	let j = 0;
	const next = (pairs: number[], from: number, end: number) => pairs.slice(from).find((k) => k >= 0) ?? end;
	for (let k = 0; k <= base.childCount; k++) {
		// What each side put in before this block of the page they started from: mine, then theirs.
		const added: Node[] = [];
		for (const end = next(m, k, mine.childCount); i < end; i++) added.push(settle(mine.child(i)));
		out.push(...added);
		for (const end = next(t, k, theirs.childCount); j < end; j++) {
			const y = theirs.child(j);
			const was = inTheirs.was.get(y);
			const b = was === undefined ? undefined : base.child(was);
			const x = was === undefined ? undefined : inMine.now[was];
			// Moved there, still here: one of them. It goes where they put it, unless it was changed or moved here too.
			if (x && b && !(inPlace.has(x) && sameBlock(x, b))) continue;
			if (b && !x && sameBlock(y, b)) continue;
			if (!added.some((a) => sameBlock(a, y))) out.push(y);
		}
		if (k === base.childCount) break;
		const b = base.child(k);
		const x = m[k] < 0 ? null : mine.child(m[k]);
		const y = t[k] < 0 ? null : theirs.child(t[k]);
		if (x) i = m[k] + 1;
		if (y) j = t[k] + 1;
		if (x && y) out.push(both(b, x, y));
		// Deleted on one side: gone, unless the other side has written in it since.
		else if (x && !sameBlock(x, b)) out.push(settle(x));
		else if (y && !sameBlock(y, b) && !inMine.now[k]) out.push(y);
	}
	return out;
}

/** Each attr from the side that changed it; `clash` when both did, differently. */
function mergeAttrs(base: Node, mine: Node, theirs: Node): { attrs: Record<string, unknown>; clash: boolean } {
	const attrs: Record<string, unknown> = { ...mine.attrs };
	const here = changedAttrs(base, mine);
	const differ = changedAttrs(mine, theirs);
	let clash = false;
	for (const key of changedAttrs(base, theirs)) {
		if (!here.includes(key)) attrs[key] = theirs.attrs[key];
		else if (differ.includes(key)) clash = true;
	}
	return { attrs, clash };
}

/**
 * Which of `bases` (oldest first) the page `theirs` was made from: the one it shares most blocks with.
 * A page that came in was often written on an older save than the last one here. Sharing as many with
 * two of them, it's the newer only when it has the words written in between; else the older, so a merge
 * keeps what was written here since, or offers it. Two sentences that are only alike aren't one made from the other.
 */
export function nearest(bases: Node[], theirs: Node): Node {
	const words = (doc: Node): string[] => doc.textBetween(0, doc.content.size, ' ', ' ').match(/[\p{L}\p{N}]+/gu) ?? [];
	/** How many words differ, from the first that does to the last. */
	const apart = (x: string[], y: string[]): number => {
		const most = Math.min(x.length, y.length);
		let start = 0;
		while (start < most && x[start] === y[start]) start++;
		let end = 0;
		while (end < most - start && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
		return x.length + y.length - 2 * (start + end);
	};
	const theirWords = words(theirs);
	const look = (base: Node) => {
		const same = pairBlocks(base, theirs).filter((j, i) => j >= 0 && sameBlock(base.child(i), theirs.child(j))).length;
		const text = words(base);
		return { base, text, blocks: base.childCount + theirs.childCount - 2 * same, far: apart(text, theirWords) };
	};
	let best = look(bases[0]);
	for (const base of bases.slice(1)) {
		const next = look(base);
		const between = apart(best.text, next.text);
		if (next.blocks < best.blocks || (next.blocks === best.blocks && between > 0 && next.far + between <= best.far)) best = next;
	}
	return best.base;
}
