/**
 * Taking an edit made elsewhere into the page on show (the file changed on disk, another window
 * saved): `reloadDoc`. Only what differs is changed, block by block and inside a block's text, so
 * the caret and selection stay with the text they were in, the blocks around them keep their ids
 * and their DOM (a picture isn't loaded again), the scroll doesn't move, a file on its way still
 * lands, and undo still takes back what was typed here. `loadDoc` (create.ts) is for another page.
 *
 * Blocks are compared without their ids: a document read from Markdown has none, and one that
 * differs only by ids is the same page, so nothing loads at all. What was typed here and isn't in
 * the other page is merged first (merge.ts).
 */
import { Fragment, Mark, Slice, type Node } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { ReplaceStep, Transform } from 'prosemirror-transform';
import { withIds } from '../model/ids';
import { RELOAD } from './runtime';

const sameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The attrs whose values differ, a block's `id` aside. */
export const changedAttrs = (a: Node, b: Node): string[] => Object.keys(a.attrs).filter((key) => key !== 'id' && !sameValue(a.attrs[key], b.attrs[key]));

/** Two nodes hold the same: every child says the same. */
export function sameContent(a: Node, b: Node): boolean {
	if (a.childCount !== b.childCount) return false;
	for (let i = 0; i < a.childCount; i++) if (!sameBlock(a.child(i), b.child(i))) return false;
	return true;
}

/** Two nodes say the same: type, marks, text, children and every attr but a block's `id`. */
export function sameBlock(a: Node, b: Node): boolean {
	if (a === b) return true;
	if (a.type !== b.type || a.childCount !== b.childCount || !Mark.sameSet(a.marks, b.marks)) return false;
	if (a.isText) return a.text === b.text;
	return !changedAttrs(a, b).length && sameContent(a, b);
}

/** How much of the longer text two blocks share at their start and end, 0 to 1. */
function alike(a: Node, b: Node): number {
	const x = a.textContent;
	const y = b.textContent;
	const most = Math.min(x.length, y.length);
	let start = 0;
	while (start < most && x[start] === y[start]) start++;
	let end = 0;
	while (end < most - start && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
	return (start + end) / Math.max(1, x.length, y.length);
}

/**
 * For each block in `a`, the place in `b` of the same block, changed or not, or -1. Blocks are found
 * by saying the same, then by id; where the ids are no help (a page read from Markdown gets new
 * ones), by how alike they are. Always in order: a block moved past another is one gone and one new.
 */
export function pairBlocks(a: Node, b: Node): number[] {
	const pairs = new Array<number>(a.childCount).fill(-1);
	const most = Math.min(a.childCount, b.childCount);
	let ids = false;
	const pair = (i: number, j: number) => {
		pairs[i] = j;
		ids ||= !!a.child(i).attrs.id && a.child(i).attrs.id === b.child(j).attrs.id;
	};
	let top = 0;
	for (; top < most && sameBlock(a.child(top), b.child(top)); top++) pair(top, top);
	let end = a.childCount;
	const shift = b.childCount - a.childCount;
	for (; end > top && end + shift > top && sameBlock(a.child(end - 1), b.child(end - 1 + shift)); end--) pair(end - 1, end - 1 + shift);

	// What's left of `b`, by id and by what it says.
	const found = new Map<string, number[]>();
	const put = (key: string, j: number) => found.set(key, [...(found.get(key) ?? []), j]);
	const says = (n: Node) => `${n.type.name} ${n.textContent}`;
	for (let j = top; j < end + shift; j++) {
		const node = b.child(j);
		if (node.attrs.id) put(`#${node.attrs.id}`, j);
		put(says(node), j);
	}
	const wants: [number, number][] = [];
	for (let i = top; i < end; i++) {
		const node = a.child(i);
		const byId = node.attrs.id ? found.get(`#${node.attrs.id}`)?.[0] : undefined;
		const j = byId ?? found.get(says(node))?.find((k) => k >= 0 && sameBlock(node, b.child(k)));
		if (j === undefined) continue;
		if (byId === undefined) found.set(says(node), found.get(says(node))!.filter((k) => k !== j));
		wants.push([i, j]);
	}
	for (const [i, j] of rising(wants)) pair(i, j);
	if (ids) return pairs;

	let from = top - 1;
	let next = 0;
	for (let i = top; i < end; i++) {
		if (pairs[i] >= 0) {
			from = pairs[i];
			continue;
		}
		if (next <= i) for (next = i + 1; next < a.childCount && pairs[next] < 0; ) next++;
		const to = next < a.childCount ? pairs[next] : b.childCount;
		const left = next - i;
		let best = -1;
		let score = 0.4;
		for (let j = from + 1; j < Math.min(to, from + 20); j++) {
			const s = b.child(j).type === a.child(i).type ? alike(a.child(i), b.child(j)) : 0;
			if (s > score) (best = j), (score = s);
		}
		// As many here as there: each is the one in its place.
		if (best < 0 && left === to - from - 1 && b.child(from + 1).type === a.child(i).type) best = from + 1;
		if (best >= 0) from = pairs[i] = best;
	}
	return pairs;
}

/** The longest run of pairs whose second places only rise. */
function rising(pairs: [number, number][]): [number, number][] {
	const tails: number[] = [];
	const before: number[] = [];
	pairs.forEach(([, j], k) => {
		let lo = 0;
		let hi = tails.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (pairs[tails[mid]][1] < j) lo = mid + 1;
			else hi = mid;
		}
		before[k] = lo ? tails[lo - 1] : -1;
		tails[lo] = k;
	});
	const out: [number, number][] = [];
	for (let k = tails.at(-1) ?? -1; k >= 0; k = before[k]) out.unshift(pairs[k]);
	return out;
}

/** Past this many changed blocks, the run they're in is replaced whole: a step for each would take longer than drawing them. */
const MOST_BLOCKS = 200;

function replace(tr: Transform, from: number, to: number, content: Fragment): void {
	if (from < to || content.size) tr.step(new ReplaceStep(from, to, new Slice(content, 0, 0)));
}

/** Steps on `tr` that turn the children of `a` (which start at `start`) into `b`'s, changing only what differs. */
function toward(tr: Transform, a: Node, b: Node, start: number): void {
	const pairs = pairBlocks(a, b);
	const same = (i: number) => sameBlock(a.child(i), b.child(pairs[i]));
	if (pairs.filter((j, i) => j < 0 || !same(i)).length > MOST_BLOCKS) pairs.forEach((j, i) => j >= 0 && !same(i) && (pairs[i] = -1));
	// From the end, so the places before a change stay as they were.
	let pos = start + a.content.size;
	let runEnd = pos;
	let j = b.childCount;
	for (let i = a.childCount - 1; i >= -1; i--) {
		if (i >= 0 && pairs[i] < 0) {
			pos -= a.child(i).nodeSize;
			continue;
		}
		const k = i < 0 ? -1 : pairs[i];
		replace(tr, pos, runEnd, Fragment.from(Array.from({ length: j - k - 1 }, (_, n) => b.child(k + 1 + n))));
		if (i < 0) break;
		runEnd = pos -= a.child(i).nodeSize;
		if (!same(i)) refine(tr, a.child(i), b.child(k), pos);
		j = k;
	}
}

/** One block turned into its other version: its text or its own blocks changed where they differ, else the whole block. */
function refine(tr: Transform, was: Node, next: Node, pos: number): void {
	const whole = (): void => replace(tr, pos, pos + was.nodeSize, Fragment.from(next));
	if (was.type !== next.type || was.isLeaf) return whole();
	const inside = new Transform(tr.doc);
	try {
		if (changedAttrs(was, next).length) inside.setNodeMarkup(pos, undefined, { ...next.attrs, ...('id' in was.attrs && { id: was.attrs.id }) });
		if (!was.isTextblock) toward(inside, was, next, pos + 1);
		else {
			const from = was.content.findDiffStart(next.content);
			const ends = was.content.findDiffEnd(next.content);
			if (from !== null && ends) {
				const over = Math.max(0, from - Math.min(ends.a, ends.b));
				replace(inside, pos + 1 + from, pos + 1 + ends.a + over, next.content.cut(from, ends.b + over));
			}
		}
	} catch {
		// Its blocks can't be changed one at a time (a node that needs all its children at once).
		return whole();
	}
	for (const step of inside.steps) tr.step(step);
}

/**
 * Shows `next` in place of the document on show without calling `onchange`, as an edit made
 * elsewhere to the same page. False when `next` says what's there already (nothing changes). The
 * undo history stays: it takes back what was done here, not what came in.
 */
export function reloadDoc(view: EditorView, next: Node): boolean {
	const { doc, tr } = view.state;
	toward(tr, doc, next, 0);
	for (const key of changedAttrs(doc, next)) tr.setDocAttribute(key, next.attrs[key]);
	if (!tr.docChanged) return false;
	view.dispatch(tr.setMeta(RELOAD, true).setMeta('addToHistory', false));
	return true;
}

/**
 * Both pages in one without the code that joins them (merge.ts, loaded later): `mine`, with each block of
 * `theirs` that is neither in it nor in a page both knew (`bases`) put after the one it follows. For a page
 * handed over as the editor goes away: a block changed on both sides is there twice, and nothing is lost.
 */
export function bothPages(mine: Node, theirs: Node, bases: readonly Node[]): Node {
	const blocks = [...mine.children];
	let at = 0;
	let added = 0;
	pairBlocks(theirs, mine).forEach((j, i) => {
		const y = theirs.child(i);
		if (j >= 0) at = Math.max(at, j + 1);
		if ((j >= 0 && sameBlock(y, mine.child(j))) || (y.isTextblock && !y.content.size) || bases.some((b) => b.children.some((x) => sameBlock(x, y)))) return;
		blocks.splice(at + added++, 0, y);
	});
	return withIds(mine.copy(Fragment.from(blocks)));
}
