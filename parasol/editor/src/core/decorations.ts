/**
 * Decorations kept up to date by where a change happened: a plugin whose decorations
 * follow from the blocks themselves (a nested block's indent, a block's color, a numbered row's
 * label, a to-do's box) maps its set through each change and builds again only for the page's
 * blocks the change touched (model/changes.ts), instead of walking the whole page on every key.
 *
 *   apply: (tr, set) => (tr.docChanged ? redecorate(set, tr, build) : set)
 *
 * `build(doc, span)` gives the decorations for the blocks in a span (every block whose node lies
 * inside it, quotes' lines too); `widen` may grow the span first, for decorations that depend on
 * the blocks around (a numbered row's label counts the rows above it).
 *
 */
import type { Node } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { changedSpan, type Span } from '../model/changes';

export type BuildDecorations = (doc: Node, span: { from: number; to: number }) => Decoration[];
export type WidenSpan = (doc: Node, span: Span) => Span;

/** The whole page as one span. */
export const wholeDoc = (doc: Node) => ({ from: 0, to: doc.content.size });

/** A set built for the whole page (a plugin's `init`). */
export const decorateAll = (doc: Node, build: BuildDecorations): DecorationSet => DecorationSet.create(doc, build(doc, wholeDoc(doc)));

/** The set after `tr`: mapped, and built again for the blocks `tr` touched. */
export function redecorate(set: DecorationSet, tr: Transaction, build: BuildDecorations, widen?: WidenSpan): DecorationSet {
	if (!tr.docChanged) return set;
	let span = changedSpan([tr]);
	if (!span) return set.map(tr.mapping, tr.doc);
	if (widen) span = widen(tr.doc, span);
	// Most of the page changed: building it all is no slower than mapping and patching.
	if (span.to - span.from > tr.doc.content.size * 0.5) return decorateAll(tr.doc, build);
	const mapped = set.map(tr.mapping, tr.doc);
	const stale = mapped.find(span.from, span.to).filter((d) => d.from >= span.from && d.to <= span.to);
	return mapped.remove(stale).add(tr.doc, build(tr.doc, span));
}

type SetInside = { local: unknown; children: unknown };
const quick = new WeakMap<DecorationSet, DecorationSet>();

/**
 * The set as a plugin's `decorations` prop gives it to the view. On every update the view
 * asks the page's set for each block's own decorations (`forChild`), and a DecorationSet answers
 * by reading every decoration at the page's level each time: thousands of blocks times thousands
 * of decorations on a long page. A set of node decorations and widgets only (no inline ones, which
 * a block would have to cut its share of) answers here from its list of blocks with decorations
 * inside them, by binary search: the same answer, in a few steps.
 *
 * Relies on DecorationSet's `local` and `children` fields (internal to prosemirror-view 1.x); if
 * they aren't there, or the set has inline decorations, the set is given as it is.
 */
export function forView(set: DecorationSet): DecorationSet;
export function forView(set: DecorationSet | undefined): DecorationSet | undefined;
export function forView(set: DecorationSet | undefined): DecorationSet | undefined {
	if (!set || set === DecorationSet.empty) return set;
	let out = quick.get(set);
	if (out) return out;
	const { local, children } = set as unknown as SetInside;
	const plain = Array.isArray(local) && Array.isArray(children) && !local.some((d: Decoration) => (d as unknown as { inline: boolean }).inline);
	if (!plain) {
		quick.set(set, set);
		return set;
	}
	// `children` is [from, to, set, from, to, set, …], sorted by from.
	const kids = children as (number | DecorationSet)[];
	out = Object.create(set) as DecorationSet;
	(out as unknown as { forChild: (offset: number, node: Node) => DecorationSet }).forChild = (offset, node) => {
		if (node.isLeaf) return DecorationSet.empty;
		let lo = 0;
		let hi = kids.length / 3;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if ((kids[mid * 3] as number) < offset) lo = mid + 1;
			else hi = mid;
		}
		return lo * 3 < kids.length && kids[lo * 3] === offset ? (kids[lo * 3 + 2] as DecorationSet) : DecorationSet.empty;
	};
	quick.set(set, out);
	return out;
}
