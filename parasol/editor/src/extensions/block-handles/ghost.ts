/**
 * The drag ghost: while a grip drag is on, the dragged blocks drawn faded beside the
 * pointer, the way Notion does. Drawn from the dragged nodes through the schema's own toDOM
 * (DOMSerializer), inside a `.pm-doc`, so list rows keep their markers (1., a., i. from the
 * source's numbering) and indents (a nested block's too), and quotes, to-dos, pictures and mentions look as they do on
 * the page. Not a picture of the DOM, and not the browser's drag image: an overlay in the editor's
 * host that follows the pointer, so it looks the same in every browser. A tall drag is cut at
 * GHOST_MAX_HEIGHT with its bottom faded and a "+N more" under it; Alt shows a + badge (a copy).
 *
 * The idea is Notion's.
 */
import { DOMSerializer, type Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { isContainer } from '../../model/blocks';
import { allListOrdinals } from '../list';
import { drawDepth } from '../nest';

/** The ghost's tallest; the rest fades out (editor-doc.css draws the fade). */
export const GHOST_MAX_HEIGHT = 240;
/** At most this many blocks are drawn; the rest are only counted. */
const MAX_BLOCKS = 40;
/** Where the ghost sits from the pointer: its first block's left edge just right of it, level with it. */
const OFFSET_X = 16;
const OFFSET_Y = -6;

type Ordinal = { ordinal: string; digits: number };

/** Sets the source's numbers on the drawn rows, and draws nested blocks in: `el` is `node` drawn, starting at `pos`. */
function number(node: PMNode, el: Element, pos: number, ordinals: Map<number, Ordinal>) {
	drawDepth(node, el);
	const o = ordinals.get(pos);
	if (o && el instanceof HTMLElement) {
		el.dataset.ordinal = o.ordinal;
		el.dataset.digits = String(o.digits);
	}
	// A container's blocks (a quote's) are its element's children, in order.
	if (isContainer(node)) {
		let at = pos + 1;
		node.forEach((child, _offset, i) => {
			const childEl = el.children[i];
			if (childEl) number(child, childEl, at, ordinals);
			at += child.nodeSize;
		});
	}
}

export class DragGhost {
	readonly el: HTMLDivElement;
	private body: HTMLDivElement;
	private more: HTMLDivElement;
	/** How far the first block sits right of the ghost's left edge (a nested row's indent). */
	private indent = 0;

	constructor(
		private view: EditorView,
		private host: HTMLElement,
		set: number[],
	) {
		const { doc, schema } = view.state;
		this.el = document.createElement('div');
		this.el.className = 'pm-drag-ghost';
		this.el.dataset.testid = 'block-drag-ghost';
		this.el.setAttribute('aria-hidden', 'true');
		this.body = document.createElement('div');
		// The page's own block styles (markers, indents, gaps) apply inside a .pm-doc.
		this.body.className = 'pm-doc pm-drag-ghost-body';
		this.body.style.width = `${view.dom.clientWidth}px`;
		const serializer = DOMSerializer.fromSchema(schema);
		const ordinals = new Map<number, Ordinal>(allListOrdinals(doc).map((o) => [o.pos, o]));
		for (const pos of set.slice(0, MAX_BLOCKS)) {
			const node = doc.nodeAt(pos);
			if (!node) continue;
			const el = serializer.serializeNode(node);
			// In place first: its gap follows the block drawn before it.
			this.body.append(el);
			if (el instanceof Element) number(node, el, pos, ordinals);
		}
		this.more = document.createElement('div');
		this.more.className = 'pm-drag-ghost-more';
		this.more.hidden = true;
		const badge = document.createElement('div');
		badge.className = 'pm-drag-ghost-copy';
		badge.textContent = '+';
		this.el.append(badge, this.body, this.more);
		host.append(this.el);
		this.measure(set.length);
	}

	/** Cuts a tall ghost and counts the blocks below the cut. */
	private measure(total: number) {
		const first = this.body.firstElementChild;
		if (first instanceof HTMLElement) this.indent = first.offsetLeft - this.body.offsetLeft;
		const tall = this.body.scrollHeight > GHOST_MAX_HEIGHT;
		this.el.classList.toggle('is-cut', tall);
		const kids = [...this.body.children] as HTMLElement[];
		const below = kids.filter((k) => k.offsetTop - this.body.offsetTop >= GHOST_MAX_HEIGHT - 24).length + Math.max(0, total - kids.length);
		this.more.hidden = below === 0;
		this.more.textContent = `+${below} more`;
	}

	/** Puts the ghost beside the pointer (client coordinates). */
	moveTo(x: number, y: number) {
		const box = this.host.getBoundingClientRect();
		this.el.style.transform = `translate(${Math.round(x - box.left + OFFSET_X - this.indent)}px, ${Math.round(y - box.top + OFFSET_Y)}px)`;
	}

	/** Alt is held: the drop copies. */
	set copy(on: boolean) {
		this.el.classList.toggle('is-copy', on);
	}

	destroy() {
		this.el.remove();
	}
}
