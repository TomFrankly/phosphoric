/**
 * How nesting looks and stays: each nested block is drawn in by its depth (a node decoration, so
 * no node's `toDOM` or node view has to know; list rows draw their own), and a block whose type
 * changes (Turn into, `# `, Backspace in a heading) keeps its depth.
 */
import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey, type Transaction } from 'prosemirror-state';
import { ReplaceAroundStep } from 'prosemirror-transform';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { decorateAll, forView, redecorate } from '../../core/decorations';
import { drawGap } from '../../core/gaps';
import { depthOf, nests } from '../../model/depth';

/** How far each depth draws a block in, in rem: a list row's indent, so a block nested under a row lines up with its text. */
export const NEST_INDENT_REM = 1.5;

export const nestKey = new PluginKey<DecorationSet>('nest');

/** How a nested block is drawn in, as DOM attributes; null for a block at the top or one that draws its own depth (a list row). */
export function nestedAttrs(node: Node): { class: string; 'data-depth': string; style: string } | null {
	const depth = nests(node) ? depthOf(node) : 0;
	if (!depth || node.type.spec.drawsDepth) return null;
	return { class: 'pm-nested', 'data-depth': String(depth), style: `margin-left: ${depth * NEST_INDENT_REM}rem` };
}

/** Draws a block in by its depth, and its gap from the block drawn before it, where it's drawn without the editor's decorations (the drag ghost, a page preview). */
export function drawDepth(node: Node, el: unknown): void {
	const attrs = nestedAttrs(node);
	if (attrs && el instanceof HTMLElement) {
		el.classList.add(attrs.class);
		el.dataset.depth = attrs['data-depth'];
		el.style.marginLeft = `${depthOf(node) * NEST_INDENT_REM}rem`;
	}
	// After its own depth: a nested block's gap depends on it.
	if (el instanceof Element) drawGap(el);
}

/** The nested blocks' decorations in a span of the page (only the blocks a change touched). */
function build(doc: Node, span: { from: number; to: number }): Decoration[] {
	const found: Decoration[] = [];
	doc.nodesBetween(span.from, span.to, (node, pos) => {
		if (!node.isBlock) return false;
		const attrs = nestedAttrs(node);
		if (attrs) found.push(Decoration.node(pos, pos + node.nodeSize, attrs));
		return !node.isTextblock;
	});
	return found;
}

/**
 * A step that changed a text block's type in place (setBlockType's, or setNodeMarkup to another
 * type) and dropped its depth: the depth it had, and where the block is in the document `trs` end with.
 */
function typeChanges(trs: readonly Transaction[]): { pos: number; depth: number }[] {
	const out: { pos: number; depth: number }[] = [];
	trs.forEach((tr, t) => {
		tr.steps.forEach((step, i) => {
			// `structure` is set by setBlockType and setNodeMarkup, but not in the typings.
			if (!(step instanceof ReplaceAroundStep) || !(step as unknown as { structure: boolean }).structure || step.insert !== 1) return;
			if (step.gapFrom !== step.from + 1 || step.gapTo !== step.to - 1 || step.slice.content.childCount !== 1) return;
			const before = tr.docs[i].nodeAt(step.from);
			const made = step.slice.content.firstChild!;
			if (!before?.isTextblock || !made.isTextblock || !nests(before) || !depthOf(before) || depthOf(made)) return;
			// A new type, or the same one made fresh (setBlockType gives new attributes, so no id): not a depth change of its own (setNodeMarkup keeps the rest).
			if (before.type === made.type && !(made.attrs.id == null && before.attrs.id != null)) return;
			let pos = tr.mapping.slice(i).map(step.from, -1);
			for (const later of trs.slice(t + 1)) pos = later.mapping.map(pos, -1);
			out.push({ pos, depth: depthOf(before) });
		});
	});
	return out;
}

export const nestPlugin = () =>
	new Plugin<DecorationSet>({
		key: nestKey,
		state: {
			init: (_, state) => decorateAll(state.doc, build),
			apply: (tr, set) => redecorate(set, tr, build),
		},
		props: { decorations: (state) => forView(nestKey.getState(state)) },
		appendTransaction(trs, _before, state) {
			if (!trs.some((t) => t.docChanged)) return null;
			const tr = state.tr;
			for (const { pos, depth } of typeChanges(trs)) {
				const node = tr.doc.nodeAt(pos);
				if (node?.isTextblock && nests(node) && !depthOf(node)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, depth });
			}
			return tr.docChanged ? tr : null;
		},
	});
