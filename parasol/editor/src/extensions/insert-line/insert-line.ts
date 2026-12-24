/**
 * The insert line: hovering the edge of a block that holds no caret (a picture, a clip, a video
 * player, a divider) shows a line with a + on it, which puts an empty paragraph there to type in.
 * Not shown where the block across that edge is already an empty paragraph.
 *
 * A plugin view on the editor's host, not a function the page calls; the app dresses the + (its tooltip, as
 * the block grip's); hidden while a block is dragged by its grip and while blocks are box-selected
 * (and adding a line lets go of them). The line and its + are the kit's (`insertLine` in
 * @parasolui/ui/drag, which Markup's Text tool draws too), handed in as `line` by the page
 * editor, since an extension loads no kit code; without it there's no line. Left out: the on/off setting.
 * Moved here from embedBoundaryInsert.ts in the restructure: which blocks hold no
 * text is now the node spec's `holdsNoText` flag, not a list of names.
 *
 *   plugins: [..., insertLinePlugin({ line: insertLine, button: (el) => tooltip(el) })]
 */
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { containers, type Container } from '../../model/blocks';
import { drawnBlocks } from '../../core/rects';
import { hasBlockSelection, withBlockSelection } from '../box-select';

/** How near (in px) the pointer has to be to an edge: the kit's `INSERT_HIT_PX`. */
const HIT_PX = 14;

/** The kit's insert line (`insertLine` in @parasolui/ui/drag), as this plugin uses it. */
type Line = {
	el: HTMLElement;
	button: HTMLButtonElement;
	show(at: { x: number; y: number; width: number }): void;
	hide(): void;
	remove(): void;
};

export interface InsertLineOptions {
	/** Makes the line and its + in the editor's host: the kit's `insertLine`. Without it the plugin draws nothing. */
	line?: (parent: HTMLElement, options: { label: string; onclick: () => void }) => Line;
	/** Dresses the + once it is made (a tooltip); returns its clean-up. */
	button?: (button: HTMLButtonElement) => (() => void) | void;
}

/** A block with no caret in it: its node spec says so (`holdsNoText`: pictures, clips, players, dividers). */
export const holdsNoText = (node: PMNode | null | undefined): boolean => !!node?.type.spec.holdsNoText;
const isBlank = (node: PMNode | null | undefined) => !!node && node.type.name === 'paragraph' && node.content.size === 0;

/** An edge between `before` and `after` gets a + when either holds no text and neither is an empty paragraph. */
const offersInsert = (before: PMNode | null, after: PMNode | null) => (holdsNoText(before) || holdsNoText(after)) && !isBlank(before) && !isBlank(after);

/** An edge a + can go on: where it is, and the blocks on each side of it (by index in their container). */
type Edge = { pos: number; c: Container; index: number };

/**
 * The edges a + can go on, per document (worked out once per document, not on every move),
 * in order: the top and bottom of each block that holds no text, in every container.
 */
const edgesByDoc = new WeakMap<PMNode, Edge[]>();
function edgesOf(doc: PMNode): Edge[] {
	let out = edgesByDoc.get(doc);
	if (out) return out;
	out = [];
	for (const c of containers(doc)) {
		let pos = c.start;
		for (let i = 0; i < c.node.childCount; i++) {
			const child = c.node.child(i);
			if (i === 0 && offersInsert(null, child)) out.push({ pos, c, index: 0 });
			const next = i + 1 < c.node.childCount ? c.node.child(i + 1) : null;
			pos += child.nodeSize;
			if (offersInsert(child, next)) out.push({ pos, c, index: i + 1 });
		}
	}
	out.sort((a, b) => a.pos - b.pos);
	edgesByDoc.set(doc, out);
	return out;
}

/**
 * Where a + can put a paragraph: the top and bottom of each block that holds no text (two such
 * blocks share the edge between them), in every container (the page, a quote).
 */
export function insertPositions(doc: PMNode): number[] {
	return edgesOf(doc).map((e) => e.pos);
}

/** An empty paragraph at `pos` (an edge between blocks), with the caret in it. A box selection lets go. */
export function insertParagraphAt(view: EditorView, pos: number) {
	const at = Math.max(0, Math.min(pos, view.state.doc.content.size));
	const tr = view.state.tr.insert(at, view.state.schema.nodes.paragraph.create());
	tr.setSelection(TextSelection.create(tr.doc, at + 1));
	if (hasBlockSelection(view.state)) withBlockSelection(tr, []);
	view.dispatch(tr.scrollIntoView());
	view.focus();
}

class InsertLine {
	private line: Line;
	private host: HTMLElement;
	private at: number | null = null;
	private undress: (() => void) | void;

	constructor(
		private view: EditorView,
		options: InsertLineOptions,
		makeLine: NonNullable<InsertLineOptions['line']>,
	) {
		this.host = view.dom.parentElement ?? view.dom;
		this.host.classList.add('pm-has-insert-line');
		this.line = makeLine(this.host, { label: 'Insert a paragraph', onclick: this.click });
		this.undress = options.button?.(this.line.button);
		this.host.addEventListener('mousemove', this.move);
		this.host.addEventListener('mouseleave', this.leave);
		window.addEventListener('scroll', this.hide, { capture: true, passive: true });
	}

	update() {
		// The page changed under the line: it shows again on the next move.
		this.hide();
	}

	destroy() {
		this.host.removeEventListener('mousemove', this.move);
		this.host.removeEventListener('mouseleave', this.leave);
		window.removeEventListener('scroll', this.hide, { capture: true });
		if (this.undress) this.undress();
		this.line.remove();
		this.host.classList.remove('pm-has-insert-line');
	}

	private hide = () => {
		this.at = null;
		this.line.hide();
	};

	/** Where an edge is drawn: between two blocks of a container (the page, a quote), or at its top or bottom. */
	private edgeY(edge: Edge): number | null {
		// The blocks as drawn (measured once per layout).
		const list = drawnBlocks(this.view, edge.c);
		const above = edge.index > 0 ? list[edge.index - 1] : undefined;
		const below = edge.index < list.length ? list[edge.index] : undefined;
		if (above === undefined) return below?.rect.top ?? null;
		if (below === undefined) return above?.rect.bottom ?? null;
		return above && below ? (above.rect.bottom + below.rect.top) / 2 : null;
	}

	private move = (e: MouseEvent) => {
		const target = e.target as Element | null;
		if (target && this.line.el.contains(target)) return;
		if (!this.view.editable || hasBlockSelection(this.view.state) || this.host.classList.contains('pm-dragging') || target?.closest('.pm-grip')) return this.hide();
		let best: { pos: number; y: number } | null = null;
		let dist = HIT_PX;
		for (const edge of edgesOf(this.view.state.doc)) {
			const y = this.edgeY(edge);
			if (y === null || Math.abs(e.clientY - y) >= dist) continue;
			dist = Math.abs(e.clientY - y);
			best = { pos: edge.pos, y };
		}
		if (!best) return this.hide();
		const box = this.host.getBoundingClientRect();
		const doc = this.view.dom.getBoundingClientRect();
		this.at = best.pos;
		this.line.show({ x: doc.left - box.left, y: best.y - box.top, width: doc.width });
	};

	private leave = (e: MouseEvent) => {
		if (e.relatedTarget instanceof Node && this.line.el.contains(e.relatedTarget)) return;
		this.hide();
	};

	private click = () => {
		if (this.at !== null) insertParagraphAt(this.view, this.at);
		this.hide();
	};
}

/** The + line on the edges of blocks that hold no text. */
export function insertLinePlugin(options: InsertLineOptions = {}): Plugin {
	const make = options.line;
	return new Plugin(make ? { view: (view) => new InsertLine(view, options, make) } : {});
}
