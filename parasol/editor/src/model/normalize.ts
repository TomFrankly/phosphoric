/**
 * The one document normalizer: repairs a document into the shape every command
 * expects. Run on load (read.ts) and after every change (extensions/normalize), so no command
 * has to clean up after another.
 *
 * What it fixes:
 *  - depth: a block that nests (list rows, and every block with the nest extension) is at
 *    most one deeper than the block above it (a block that can't nest is depth 0), and at depth 0
 *    first in its container; a depth that isn't a whole
 *    number ≥ 0 is read as one, and a list row's unknown kind as a bullet;
 *  - empty containers (a quote with nothing in it) are removed;
 *  - a node is unwrapped (replaced by the blocks it holds) when its spec says so: inside a node of
 *    a type its `unwrapInside` names (a column list in a column), or with fewer children than its
 *    `minChildren` (a column list left with one column becomes that column's blocks);
 *  - a line break written into text ("\n" in a text node, as a description or a pasted `<pre>` brings
 *    it) becomes a `hard_break`, outside code. The schema models a line break as that node, and the
 *    browser's DOM is read back with newlines folded into spaces, so a "\n" left in text shows as a
 *    line break until the first keystroke in its block, then every one in the block is gone;
 *  - the document is never empty: it gets one empty paragraph.
 * Nested `ul`/`ol`/`li` JSON is flattened to rows before the document is built (migrate.ts).
 *
 * Pure: ProseMirror only.
 */
import { Fragment, type Node } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import { childIndexAt } from './blocks';
import { depthAbove, nests } from './depth';

declare module 'prosemirror-model' {
	interface NodeSpec {
		/** With fewer children than this, the node is unwrapped: replaced by the blocks it holds (a column list needs two columns). */
		minChildren?: number;
		/**
		 * A container this answers true for stays when its last block leaves, with one empty paragraph:
		 * its attributes hold something the person wrote (a callout's title). Any other goes with its last block.
		 */
		keepsEmpty?: (node: Node) => boolean;
		/** Inside a node of one of these types the node is unwrapped (a column list in a column). Leave it out to allow the nesting. */
		unwrapInside?: string[];
	}
}
/**
 * The page's blocks a change touched (`from` to `to`, whole blocks of the page: model/changes.ts),
 * in a document that was normal before the change. Only those blocks, and the blocks right
 * after them whose depth they decide, can need a fix, so the normalizer looks at them alone.
 */
export type Touched = { from: number; to: number };

const KINDS = new Set(['bullet', 'ordered', 'todo']);
const LIST = 'flat_list_item';

/** A block that holds blocks (the document, a quote): not text, not a leaf, not an atom that draws its children itself (a database view block's tabs). */
const holdsBlocks = (node: Node) => !node.isTextblock && !node.isLeaf && !node.inlineContent && !node.type.spec.atom;

/**
 * Documents known to be normal: ones `read.ts` made and every one the normalize
 * plugin left. After a change to one, only the blocks it touched are checked; any other document is
 * checked whole, once.
 */
const normalDocs = new WeakSet<Node>();

/** Says `doc` is normal: every fix has been applied to it. */
export function markNormal(doc: Node): void {
	normalDocs.add(doc);
}

/** Whether `doc` is known to be normal (`markNormal`). */
export const isKnownNormal = (doc: Node): boolean => normalDocs.has(doc);

/**
 * Applies every fix to `tr` as steps; returns whether it changed anything. With `touched`, the
 * document was normal before a change to those blocks, and only they (and what follows from them) are checked.
 */
export function normalizeTr(tr: Transform, touched?: Touched): boolean {
	const steps = tr.steps.length;
	unwrapNodes(tr, touched && mapTouched(tr, steps, touched));
	removeEmptyContainers(tr, touched && mapTouched(tr, steps, touched));
	unwrapNodes(tr, touched && mapTouched(tr, steps, touched));
	clampLists(tr, touched && mapTouched(tr, steps, touched));
	breakLines(tr, touched && mapTouched(tr, steps, touched));
	fillEmptyDoc(tr);
	return tr.steps.length > steps;
}

/** The document with every fix applied (the same node if nothing needed fixing). */
export function normalizeDoc(doc: Node): Node {
	const tr = new Transform(doc);
	normalizeTr(tr);
	return tr.doc;
}

/**
 * Quotes and other containers with nothing in them (or only containers with nothing in them),
 * each removed whole; if that's every block, the page gets one empty paragraph instead.
 */
function removeEmptyContainers(tr: Transform, touched?: Touched) {
	const hollow = (node: Node): boolean => node.isBlock && holdsBlocks(node) && !keepsEmpty(node) && every(node, hollow);
	const gone: { from: number; to: number; fill?: Node }[] = [];
	const look = (node: Node, pos: number) => {
		if (node.isTextblock || node.isLeaf) return false;
		if (keepsEmpty(node) && !node.childCount) {
			gone.push({ from: pos + 1, to: pos + 1, fill: blankBlock(tr.doc) });
			return false;
		}
		if (!hollow(node)) return true;
		gone.push({ from: pos, to: pos + node.nodeSize });
		return false;
	};
	if (touched) tr.doc.nodesBetween(touched.from, touched.to, look);
	else tr.doc.descendants(look);
	if (!gone.length) return;
	if (every(tr.doc, hollow)) tr.replaceWith(0, tr.doc.content.size, blankBlock(tr.doc));
	else for (const r of gone.reverse()) r.fill ? tr.insert(r.from, r.fill) : tr.delete(r.from, r.to);
}

/** Whether an emptied container stays (`keepsEmpty`). */
export const keepsEmpty = (node: Node): boolean => !!node.type.spec.keepsEmpty?.(node);

const every = (parent: Node, test: (n: Node) => boolean) => {
	for (let i = 0; i < parent.childCount; i++) if (!test(parent.child(i))) return false;
	return true;
};

/** True when the node is in the `block` group (a container can hold it). */
const isBlock = (node: Node) => (node.type.spec.group ?? '').split(' ').includes('block');

/** The blocks a node holds, through any layer that isn't blocks (a column list's columns). */
export function heldBlocks(node: Node): Node[] {
	const out: Node[] = [];
	node.forEach((child) => {
		if (isBlock(child) || child.isTextblock || child.isLeaf) out.push(child);
		else out.push(...heldBlocks(child));
	});
	return out;
}

/** True when the node's spec says it can't be where it is or as it is (see `minChildren`, `unwrapInside`). */
function unwrapsHere(node: Node, ancestors: Node[]): boolean {
	const { minChildren, unwrapInside } = node.type.spec;
	if (node.isTextblock || node.isLeaf) return false;
	if (minChildren && node.childCount < minChildren) return true;
	return !!unwrapInside?.length && ancestors.some((a) => unwrapInside.includes(a.type.name));
}

/** Each node its spec says is unwrapped, replaced by the blocks it holds (outermost first; those blocks are checked on the next pass). */
/** `touched` carried through the steps added to `tr` since `steps` (fixes before this one moved blocks). */
function mapTouched(tr: Transform, steps: number, touched: Touched): Touched {
	if (tr.steps.length === steps) return touched;
	const map = tr.mapping.slice(steps);
	return { from: map.map(touched.from, -1), to: map.map(touched.to, 1) };
}

/** With `touched`, only the page's blocks in that span are looked in (the rest was normal before). */
function unwrapNodes(tr: Transform, touched?: Touched) {
	for (let pass = 0; pass < 4; pass++) {
		const found: { pos: number; node: Node }[] = [];
		const visit = (parent: Node, start: number, ancestors: Node[]) => {
			parent.forEach((child, offset) => {
				const pos = start + offset;
				if (touched && parent === tr.doc && (pos + child.nodeSize < touched.from || pos > touched.to)) return;
				if (child.isTextblock || child.isLeaf) return;
				if (unwrapsHere(child, ancestors)) found.push({ pos, node: child });
				else visit(child, pos + 1, [...ancestors, child]);
			});
		};
		visit(tr.doc, 0, []);
		if (!found.length) return;
		for (const { pos, node } of found.reverse()) {
			const blocks = heldBlocks(node);
			if (blocks.length) tr.replaceWith(pos, pos + node.nodeSize, blocks);
			else tr.delete(pos, pos + node.nodeSize);
		}
	}
}

/** An empty paragraph (or the schema's first block type). */
const blankBlock = (doc: Node) => (doc.type.schema.nodes.paragraph ?? doc.type.contentMatch.defaultType!).create();

/** Each container's blocks: a whole-number depth, at most one under the block above. */
function clampLists(tr: Transform, touched?: Touched) {
	const fixes: { pos: number; attrs: Record<string, unknown> }[] = [];
	const visit = (container: Node, start: number) => {
		let prev: number | null = null; // the depth of the block above (0 for one that can't nest), or null first
		container.forEach((child, offset) => {
			const pos = start + offset;
			if (nests(child)) {
				const raw = Number(child.attrs.depth);
				const max = prev === null ? 0 : prev + 1;
				const depth = Math.min(Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0, max);
				const list = child.type.name === LIST;
				const kind = !list || KINDS.has(child.attrs.kind) ? child.attrs.kind : 'bullet';
				if (depth !== child.attrs.depth || kind !== child.attrs.kind) fixes.push({ pos, attrs: list ? { ...child.attrs, depth, kind } : { ...child.attrs, depth } });
				prev = depth;
			} else prev = depthAbove(child);
			if (holdsBlocks(child)) visit(child, pos + 1);
		});
	};
	if (!touched) visit(tr.doc, 0);
	else clampPage(tr.doc, touched, fixes, visit);
	for (const f of fixes) tr.setNodeMarkup(f.pos, undefined, f.attrs);
}

/**
 * clampLists for the touched blocks of the page: from the first touched block (counting from the
 * depth of the block above it), their containers' blocks too, and on past the last one for as long
 * as a block's depth still has to change (a row outdented takes the rows under it along).
 */
function clampPage(doc: Node, touched: Touched, fixes: { pos: number; attrs: Record<string, unknown> }[], visit: (container: Node, start: number) => void) {
	if (!doc.childCount) return;
	const first = Math.min(childIndexAt(doc, touched.from), doc.childCount - 1);
	const last = Math.min(childIndexAt(doc, Math.max(touched.from, touched.to - 1)), doc.childCount - 1);
	let pos = 0;
	for (let i = 0; i < first; i++) pos += doc.child(i).nodeSize;
	let prev: number | null = null;
	if (first > 0) {
		const above = doc.child(first - 1);
		prev = depthAbove(above);
	}
	for (let i = first; i < doc.childCount; pos += doc.child(i).nodeSize, i++) {
		const child = doc.child(i);
		const had = fixes.length;
		if (nests(child)) {
			const raw = Number(child.attrs.depth);
			const max = prev === null ? 0 : prev + 1;
			const depth = Math.min(Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0, max);
			const list = child.type.name === LIST;
			const kind = !list || KINDS.has(child.attrs.kind) ? child.attrs.kind : 'bullet';
			if (depth !== child.attrs.depth || kind !== child.attrs.kind) fixes.push({ pos, attrs: list ? { ...child.attrs, depth, kind } : { ...child.attrs, depth } });
			prev = depth;
		} else prev = depthAbove(child);
		// Past the touched blocks, a block that needed nothing leaves the rest as they were.
		if (i > last && fixes.length === had) break;
		if (i <= last && holdsBlocks(child)) visit(child, pos + 1);
	}
}

const NEWLINE = /\r\n?|\n/;

/**
 * Each "\n" (or "\r\n", "\r") in the text of a block that isn't code, as a `hard_break`. A block
 * that can't hold one (a schema without it, a title) is left as it is.
 */
function breakLines(tr: Transform, touched?: Touched) {
	const br = tr.doc.type.schema.nodes.hard_break;
	if (!br) return;
	const found: { pos: number; node: Node; pieces: Fragment }[] = [];
	const look = (node: Node, pos: number, parent: Node | null, index: number) => {
		if (!node.isText) return !node.isTextblock || node.type.whitespace !== 'pre';
		if (!parent || !NEWLINE.test(node.text!)) return false;
		const parts: Node[] = [];
		node.text!.split(NEWLINE).forEach((text, i) => {
			if (i) parts.push(br.create());
			if (text) parts.push(node.type.schema.text(text, node.marks));
		});
		const pieces = Fragment.from(parts);
		if (parent.canReplace(index, index + 1, pieces)) found.push({ pos, node, pieces });
		return false;
	};
	if (touched) tr.doc.nodesBetween(touched.from, touched.to, look);
	else tr.doc.descendants(look);
	for (const { pos, node, pieces } of found.reverse()) tr.replaceWith(pos, pos + node.nodeSize, pieces);
}

/** A document with no blocks gets one empty paragraph (or its schema's first block type). */
function fillEmptyDoc(tr: Transform) {
	if (tr.doc.childCount === 0) tr.insert(0, blankBlock(tr.doc));
}
