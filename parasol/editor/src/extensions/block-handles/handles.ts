/**
 * The block grip: a handle beside the block under the pointer (or the one holding the caret, so
 * the keyboard reveals it too). Click it for the block menu; drag it to move the block, with a line
 * where it will land and the page scrolling near its edges. ⌘/ opens the same menu from the
 * keyboard. A grip on a box-selected block (boxSelect.ts) drags and opens the menu for all of them;
 * a click selects the grip's block first (Shift+click extends the selection).
 * Once a press moves past the threshold, the drag itself is drag.ts (ghost, depth by x, quotes, Alt).
 *
 * The drag runs on mouse events (not the browser's drag and drop, which can't show a line between
 * blocks of any kind), with a threshold, first-line placement and auto-scroll. Every block has a grip, a quote's later lines too,
 * in the page's gutter beside the quote's own; the grip beside a quote's first line is the quote's (geometry.ts).
 *
 *   plugins: [..., blockHandlesPlugin({ onmenu: (blocks, anchor) => …, grip: (el) => tooltip(el) })]
 *
 * Moved here from blockHandles.ts in the restructure; its measuring went to
 * geometry.ts and the ⌥⇧↑ ⌥⇧↓ move to move.ts.
 */
import { Plugin, type EditorState, type PluginView } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { blockOf, isEmptyDoc } from '../../model/blocks';
import { blockPosAt, withGroupsAt } from '../block-commands';
import { gripSelection, selectBlocks } from '../box-select';
import { BlockDrag } from './drag';
import { blockAtPoint, boxedBlocks, firstLineMiddle, gripBlock, gutterBlock, scrollerOf } from './geometry';
import { showBoxes } from '../../core/block-boxes';
import { dropRects } from '../../core/rects';
import { blockHandlesKey, sourcesField, sourcesOf } from './sources';
import { touchHold, type BlockHoldOptions } from './touch-hold-later';

export { blockHandlesKey };

/** How far the pointer moves before a press on the grip is a drag. */
const DRAG_THRESHOLD = 5;
/** The grip's size and its gap from the block (editor-doc.css draws it at this size). */
/** The grip is a narrow pill a line tall (design rule 88). */
const GRIP_W = 16;
const GRIP_H = 22;
/** As far as a selected block's box reaches past its text (editor-doc.css), so the grip stands clear of it. */
const GRIP_GAP = 6;
/** The room the grip needs above and below it inside the visible scroll area to show. */
const GRIP_ROOM = 4;

/**
 * True when a grip from `top` to `bottom` (window pixels), with GRIP_ROOM above and below, is inside
 * the part of `scroller` (or the window) that shows: a block half scrolled under a sticky header
 * shows no clipped grip over the header's edge.
 */
export function gripInView(top: number, bottom: number, scroller: HTMLElement | null): boolean {
	const r = scroller?.getBoundingClientRect();
	const from = Math.max(0, r ? r.top + scroller!.clientTop : 0);
	const to = Math.min(window.innerHeight, r ? r.top + scroller!.clientTop + scroller!.clientHeight : window.innerHeight);
	return top - GRIP_ROOM >= from && bottom + GRIP_ROOM <= to;
}

const GRIP_SVG =
	'<svg viewBox="0 0 8 14" aria-hidden="true"><circle cx="2" cy="2" r="1"/><circle cx="6" cy="2" r="1"/><circle cx="2" cy="7" r="1"/><circle cx="6" cy="7" r="1"/><circle cx="2" cy="12" r="1"/><circle cx="6" cy="12" r="1"/></svg>';

/**
 * The block menu is wanted: for `blocks` (block starts: the grip's block, or every box-selected
 * block when it is one of them), beside `anchor` (the grip). `pos` is the grip's own block;
 * `keyboard` when ⌘/ opened it (its first row takes focus).
 */
export type BlockMenuOpen = (menu: { pos: number; blocks: number[]; boxed: boolean; anchor: HTMLElement; keyboard: boolean }) => void;

export interface BlockHandlesOptions extends BlockHoldOptions {
	onmenu: BlockMenuOpen;
	/** Dresses the grip once it is made (a tooltip); returns its clean-up. */
	grip?: (grip: HTMLButtonElement) => (() => void) | void;
}

/** `pos` is the grip's block; `set` the blocks it drags (block starts; with a box selection, all of them). */
type Press = { pos: number; set: number[]; boxed: boolean; shift: boolean; x: number; y: number };

const handles = new WeakMap<EditorView, BlockHandles>();

class BlockHandles implements PluginView {
	readonly grip: HTMLButtonElement;
	private line: HTMLDivElement;
	private host: HTMLElement;
	private undress: (() => void) | void;
	/** Where the block the grip is beside starts, or -1. */
	private pos = -1;
	/** That block's element when the grip was placed. */
	private dom: HTMLElement | null = null;
	private hovered = -1;
	/** The menu is open for this block: the grip stays on it. */
	private held = -1;
	/** The grip is pressed; `drag` once the pointer has moved far enough. */
	private press: Press | null = null;
	private drag: BlockDrag | null = null;
	/** A finger's way to the same: hold the block itself. */
	private letGo: () => void;

	constructor(
		private view: EditorView,
		private options: BlockHandlesOptions,
	) {
		this.host = view.dom.parentElement!;
		this.host.classList.add('pm-has-grip');
		this.grip = document.createElement('button');
		this.grip.type = 'button';
		this.grip.className = 'pm-grip';
		// Out of the tab order: the keyboard opens the menu with ⌘/ from the block itself.
		this.grip.tabIndex = -1;
		this.grip.hidden = true;
		this.grip.setAttribute('aria-label', 'Block options');
		this.grip.setAttribute('aria-haspopup', 'menu');
		this.grip.setAttribute('aria-expanded', 'false');
		// The keyboard's way to the same menu: ⌘/ (Ctrl+/ off a Mac) from the block or the block selection.
		this.grip.setAttribute('aria-keyshortcuts', /Mac|iP(hone|[oa]d)/.test(globalThis.navigator?.platform ?? '') ? 'Meta+/' : 'Control+/');
		this.grip.dataset.testid = 'block-grip';
		this.grip.innerHTML = GRIP_SVG;
		this.line = document.createElement('div');
		this.line.className = 'pm-drop-line';
		this.line.hidden = true;
		this.line.dataset.testid = 'block-drop-line';
		this.host.append(this.grip, this.line);
		this.undress = options.grip?.(this.grip);
		this.grip.addEventListener('mousedown', this.down);
		document.addEventListener('mousemove', this.move, { passive: true });
		view.dom.addEventListener('focusin', this.refresh);
		view.dom.addEventListener('focusout', this.refresh);
		window.addEventListener('scroll', this.scrolled, { capture: true, passive: true });
		this.letGo = touchHold(view, this.host, this.line, options);
		handles.set(view, this);
	}

	update(view: EditorView, prev: EditorState) {
		const sources = sourcesOf(view.state);
		if (sources !== sourcesOf(prev)) showBoxes(view, 'dragged', sources.find().map((d) => d.from));
		if (!this.stays(prev)) this.place();
	}

	/**
	 * Whether the grip is still where it was placed, so a keystroke needn't measure it again
	 * (a layout read in the middle of the keystroke): it's beside the same block, that block is the
	 * same element, and the change, if any, began inside it, so nothing above it moved and its first
	 * line is where it was.
	 */
	private stays(prev: EditorState): boolean {
		if (this.pos < 0 || this.press || this.grip.hidden || !this.dom?.isConnected || !this.view.editable) return false;
		const { state } = this.view;
		if (this.target(state) !== this.pos) return false;
		if (state.doc === prev.doc) return true;
		if (isEmptyDoc(state.doc)) return false;
		const from = prev.doc.content.findDiffStart(state.doc.content);
		return from === null || from > this.pos;
	}

	/** The block the grip goes beside: the held one, else the hovered one, else the one holding the caret. */
	private target(state: EditorState): number {
		// The caret in a quote's first line: the quote's grip, as the pointer there shows.
		const caret = this.view.hasFocus() ? gripBlock(state.doc, blockPosAt(state)) : -1;
		return this.press?.pos ?? (this.held >= 0 ? this.held : this.hovered >= 0 ? this.hovered : caret);
	}
	destroy() {
		this.letGo();
		this.stopDrag();
		if (this.undress) this.undress();
		this.grip.remove();
		this.line.remove();
		this.host.classList.remove('pm-has-grip');
		document.removeEventListener('mousemove', this.move);
		this.view.dom.removeEventListener('focusin', this.refresh);
		this.view.dom.removeEventListener('focusout', this.refresh);
		window.removeEventListener('scroll', this.scrolled, { capture: true });
		cancelAnimationFrame(this.scrollFrame);
		showBoxes(this.view, 'dragged', []);
		dropRects(this.view);
		handles.delete(this.view);
	}

	/** Opens the menu for a block (and the box-selected blocks, when it is one of them). */
	open(pos: number, keyboard = false) {
		const boxed = boxedBlocks(this.view);
		const inBox = boxed.includes(pos);
		this.held = pos;
		this.place();
		this.options.onmenu({ pos, blocks: inBox ? boxed : [pos], boxed: inBox, anchor: this.grip, keyboard });
	}
	/**
	 * A click on the grip: its block becomes the block selection (a click inside the
	 * selection keeps it; a text selection across blocks becomes those blocks) and the menu opens
	 * for it. Shift+click extends the selection to the block instead, with no menu.
	 */
	click(pos: number, shift: boolean) {
		selectBlocks(this.view, gripSelection(this.view.state, pos, shift));
		if (shift) return this.view.focus();
		this.open(pos);
	}
	/** The menu closed. */
	release() {
		this.held = -1;
		this.place();
	}

	private refresh = () => this.place();
	/** A scroll: the grip is checked again, once a frame, for whether it is still in view. */
	private scrollFrame = 0;
	private scrolled = () => {
		if (this.grip.hidden || this.scrollFrame) return;
		this.scrollFrame = requestAnimationFrame(() => {
			this.scrollFrame = 0;
			if (!this.view.isDestroyed) this.place();
		});
	};

	private blockAt(x: number, y: number): number {
		// On the grip itself, it stays beside the block it is beside (a quote's line grip sits over the quote's bar).
		if (!this.grip.hidden && this.pos >= 0) {
			const g = this.grip.getBoundingClientRect();
			if (x >= g.left && x <= g.right && y >= g.top && y <= g.bottom) return this.pos;
		}
		return blockAtPoint(this.view, x, y, GRIP_W + GRIP_GAP);
	}

	private move = (e: MouseEvent) => {
		if (this.press) return this.dragTo(e);
		const box = this.host.getBoundingClientRect();
		const inside = e.clientX >= box.left - GRIP_W - GRIP_GAP * 2 && e.clientX <= box.right && e.clientY >= box.top - 4 && e.clientY <= box.bottom + 4;
		const hovered = inside ? this.blockAt(e.clientX, e.clientY) : -1;
		if (hovered === this.hovered) return;
		this.hovered = hovered;
		this.place();
	};

	/** Puts the grip beside the held block, else the hovered one, else the one holding the caret. */
	private place() {
		const { state } = this.view;
		const pos = this.target(state);
		const dom = blockOf(state.doc, pos) ? this.view.nodeDOM(pos) : null;
		// An empty page's one line shows its grip only under the pointer (Notion's), not for the caret
		// alone: the page opens with the caret in it, and a grip there before anything is written is noise.
		// A grip whose menu is open, or that is pressed, stays wherever the pointer goes: the menu hangs
		// from it, and a hidden grip would hide the menu with it.
		const quiet = isEmptyDoc(state.doc) && pos !== this.hovered && pos !== this.held && pos !== this.press?.pos;
		if (!(dom instanceof HTMLElement) || !this.view.editable || quiet) {
			this.grip.hidden = true;
			this.pos = -1;
			this.dom = null;
			return;
		}
		this.pos = pos;
		this.dom = dom;
		const box = this.host.getBoundingClientRect();
		const rect = dom.getBoundingClientRect();
		// A quote's lines line their grips up with the quote's, in the page's gutter.
		const gutter = gutterBlock(state.doc, pos);
		const edge = gutter === pos ? null : this.view.nodeDOM(gutter);
		const left = edge instanceof HTMLElement ? edge.getBoundingClientRect().left : rect.left;
		this.grip.hidden = false;
		this.grip.classList.toggle('is-open', this.held === pos);
		this.grip.setAttribute('aria-expanded', String(this.held === pos));
		this.grip.style.left = `${Math.round(left - box.left - GRIP_W - GRIP_GAP)}px`;
		const top = rect.top + firstLineMiddle(dom) - GRIP_H / 2;
		this.grip.style.top = `${Math.round(top - box.top)}px`;
		// Only fully in view; kept in place (not hidden), so the pointer over it still finds it.
		this.grip.style.visibility = gripInView(top, top + GRIP_H, scrollerOf(this.host)) ? '' : 'hidden';
	}

	private down = (e: MouseEvent) => {
		if (e.button !== 0 || this.pos < 0) return;
		// The caret and the page's focus stay where they are.
		e.preventDefault();
		const boxed = boxedBlocks(this.view);
		const inBox = boxed.includes(this.pos);
		const set = withGroupsAt(this.view.state.doc, inBox ? boxed : [this.pos]);
		this.press = { pos: this.pos, set, boxed: inBox, shift: e.shiftKey, x: e.clientX, y: e.clientY };
		document.addEventListener('mouseup', this.up);
	};

	/** The pointer moved with the grip pressed: past the threshold, the drag starts. */
	private dragTo(e: MouseEvent) {
		const press = this.press!;
		// The button came up where the page couldn't see it (another window, outside this one): no drag.
		if (!(e.buttons & 1)) return this.stopDrag();
		if (!this.drag) {
			if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_THRESHOLD) return;
			this.drag = new BlockDrag(this.view, this.host, this.line, press.set, press.boxed, press.x, e.altKey, () => this.stopDrag());
		}
		this.drag.move(e.clientX, e.clientY, e.altKey);
	}

	private up = (e: MouseEvent) => {
		const press = this.press;
		const drag = this.drag;
		this.drag = null;
		this.stopDrag();
		if (!press) return;
		if (!drag) return this.click(press.pos, press.shift);
		drag.drop();
		// The grip goes to the block now under the pointer (no mousemove has said so yet).
		this.hovered = this.blockAt(e.clientX, e.clientY);
		this.place();
	};

	private stopDrag() {
		this.drag?.end();
		this.drag = null;
		this.press = null;
		document.removeEventListener('mouseup', this.up);
		this.place();
	}
}

/** The grip, the drag and the menu's opener. */
export function blockHandlesPlugin(options: BlockHandlesOptions): Plugin {
	return new Plugin({ key: blockHandlesKey, state: sourcesField, props: { decorations: sourcesOf }, view: (view) => new BlockHandles(view, options) });
}

/** ⌘/: the menu of the box-selected blocks, or of the block holding the caret, beside its grip. */
export function openBlockMenu(view: EditorView): boolean {
	const h = handles.get(view);
	if (!h || isEmptyDoc(view.state.doc)) return false;
	const boxed = boxedBlocks(view);
	h.open(boxed[0] ?? gripBlock(view.state.doc, blockPosAt(view.state)), true);
	return true;
}

/** The menu closed: the grip goes back to following the pointer. */
export function releaseBlockMenu(view: EditorView) {
	handles.get(view)?.release();
}
