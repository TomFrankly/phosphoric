/**
 * What PageEditor needs when the page changed somewhere else while someone was typing here: the
 * merge, and the notice that offers what it couldn't put in the page. Loaded once the page has shown.
 */
import { Fragment, type Node } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import type { EditorView } from 'prosemirror-view';
import { mergeDocs, nearest, type MergeConflict } from '../core/merge';
import { sameBlock } from '../core/reload';
import { findBlockById, withIds } from '../model/ids';

export { nearest };
export { default as ChangedElsewhere } from './ChangedElsewhere.svelte';
export type Conflict = MergeConflict;

/** What to say about a block in one line: its words, or what it is when it has none. */
export const wordsOf = (node: Node): string => node.textBetween(0, node.content.size, ' ', ' ').trim() || node.type.name.replace(/_/g, ' ');

/** The other version of a block as it goes in the page: itself, or what it holds when it can't stand there. One copy per conflict, with ids of its own, so putting it in twice is the same page. */
const copies = new WeakMap<Conflict, Fragment[]>();

function copyOf(c: Conflict): Fragment[] {
	const made = copies.get(c);
	if (made) return made;
	const { paragraph } = c.theirs.type.schema.nodes;
	const other = bare(c.theirs);
	// A block that only stands inside its own kind (a toggle's title, a cell) comes as what it holds, or at worst as its words.
	const standing = [Fragment.from(other), other.isTextblock ? Fragment.from(paragraph.create(null, other.content)) : other.content, Fragment.from(paragraph.create(null, other.type.schema.text(wordsOf(other))))];
	const top = other.type.schema.topNodeType;
	const copy = standing.map((content) => withIds(top.create(null, content)).content);
	copies.set(c, copy);
	return copy;
}

/** The other version of each block put under this one (at the page's end when it's gone since). */
function putBoth(tr: Transform, conflicts: readonly Conflict[]): void {
	for (const c of conflicts) {
		const at = c.mine.attrs.id ? findBlockById(tr.doc, c.mine.attrs.id) : null;
		const $at = tr.doc.resolve(at ? at.pos : tr.doc.content.size);
		let placed = false;
		for (let depth = $at.depth; depth >= 0 && !placed; depth--) {
			const parent = $at.node(depth);
			const index = at ? $at.index(depth) + 1 : parent.childCount;
			const pos = at ? $at.posAtIndex(index, depth) : tr.doc.content.size;
			for (const content of copyOf(c))
				if (!placed && content.size && parent.canReplace(index, index, content)) {
					tr.insert(pos, content);
					placed = true;
				}
		}
	}
}

/** Keep both, in the page on show, as one undo step. */
export function keepBoth(view: EditorView, conflicts: readonly Conflict[]): void {
	const { tr } = view.state;
	putBoth(tr, conflicts);
	view.dispatch(tr);
}

/** The page with both versions of each block nobody has chosen between yet: what is saved meanwhile. */
export function withBoth(doc: Node, conflicts: readonly Conflict[]): Node {
	const tr = new Transform(doc);
	putBoth(tr, conflicts);
	return tr.doc;
}

/**
 * `next`, made by merging a page that came in with `withBoth(was, conflicts)`, as it shows here: without
 * the copies, for the conflicts still `open`. One is answered when someone chose there: a version
 * deleted, or the copy written in.
 */
function withoutCopies(next: Node, was: Node, conflicts: readonly Conflict[]): { doc: Node; open: Conflict[] } {
	const tr = new Transform(next);
	const open = conflicts.filter((c) => {
		const blocks = copyOf(c).flatMap((f) => f.content);
		const here = blocks.flatMap((b) => (b.attrs.id && findBlockById(tr.doc, b.attrs.id) ? [b] : []));
		const mine = c.mine.attrs.id ? findBlockById(tr.doc, c.mine.attrs.id)?.node : undefined;
		const before = c.mine.attrs.id ? findBlockById(was, c.mine.attrs.id)?.node : undefined;
		// The copy is gone; still open when this side's block went back too: the page that came was an older one.
		if (!here.length) return !!mine && !!before && !sameBlock(mine, before);
		if ((before && !mine) || here.some((b) => !sameBlock(findBlockById(tr.doc, b.attrs.id)!.node, b))) return false;
		for (const b of here) {
			const { pos, node } = findBlockById(tr.doc, b.attrs.id)!;
			tr.delete(pos, pos + node.nodeSize);
		}
		return true;
	});
	return { doc: tr.doc, open };
}

/**
 * A page that came in (`theirs`), and the one on show (`was`) with the conflicts still `open` in it, made one:
 * the page to show, the conflicts still open and the new ones. A new one on the same block replaces the open one.
 */
export function join(bases: Node[], was: Node, theirs: Node, open: readonly Conflict[], given: readonly Node[]): { doc: Node; open: Conflict[]; found: Conflict[] } {
	const base = nearest(bases, theirs);
	// Their page can have been written on one that holds both versions, or on an earlier one, without the copies.
	const held = open.length > 0 && open.every((c) => copyOf(c).some((f) => f.content.every((b) => base.children.some((x) => sameBlock(x, b) && x.attrs.id !== c.mine.attrs.id))));
	const merged = mergeDocs(base, held ? withBoth(was, open) : was, theirs, { known: bases, given });
	const now = held ? withoutCopies(merged.doc, was, open) : { doc: merged.doc, open: [...open] };
	const again = new Set(merged.conflicts.map((c) => c.mine.attrs.id));
	return { doc: now.doc, open: now.open.filter((c) => !again.has(c.mine.attrs.id)), found: merged.conflicts };
}

function bare(node: Node): Node {
	if (node.isText || !('id' in node.attrs)) return node.isLeaf ? node : node.copy(Fragment.from(node.children.map(bare)));
	return node.type.create({ ...node.attrs, id: null }, Fragment.from(node.children.map(bare)), node.marks);
}
