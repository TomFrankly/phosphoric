/**
 * Hemingway mode's view side: keeps the caret's line 40% down the editor's scroller (typewriter
 * scrolling), and stops the wheel while navigation is locked.
 *
 * With Keep the line in place on, after every change of the selection or the document the caret is
 * measured and the scroller moved so the line's middle sits on the anchor: at once while the caret
 * stays in its block (the page slides under the line as you type), smoothly when it moves to another
 * block. With it off, only a move to another block scrolls: that block's middle comes smoothly to
 * the anchor, and typing inside it doesn't scroll.
 *
 * The editor's `pm-hw-anchored` class (plugin.ts) pads the page so its first and last lines can
 * reach the anchor: 40% of the scroller's height above the text and 60% below
 * (`--pm-hw-room`, `--pm-hw-room-end`, measured here and again whenever the scroller changes size),
 * so it fits a side peek or a short pane as well as the window.
 *
 * A page with a title above the editor marks the element that holds the whole page with
 * `data-pm-page` (HEMINGWAY_PAGE_ATTR; PageShell marks its scroll). The room above then goes on that element,
 * above the title (`pm-hw-page`), instead of between the title and the first block: the page starts
 * lower as a whole and the title keeps its usual gap to the text.
 */
import type { EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { reducedMotion } from '../scroll';
import type { HemingwayOptions } from './plugin';

/** Where the caret's line sits, as a share of the scroller's height from its top. */
export const ANCHOR = 0.4;

/** The attribute that marks the element holding a page from its title down: the room above goes above the title. */
export const HEMINGWAY_PAGE_ATTR = 'data-pm-page';
/** The class on that element while the room is on it (editor-doc.css). */
const PAGE_CLASS = 'pm-hw-page';

type Read = (state: EditorState) => { options: HemingwayOptions | null; active: number };

/** The nearest ancestor that scrolls up and down, or the page's own scroller. */
function scrollerOf(dom: Element): Element {
	for (let el = dom.parentElement; el && el !== dom.ownerDocument.body && el !== dom.ownerDocument.documentElement; el = el.parentElement) {
		const { overflowY } = getComputedStyle(el);
		if (overflowY === 'auto' || overflowY === 'scroll') return el;
	}
	return dom.ownerDocument.scrollingElement ?? dom.ownerDocument.documentElement;
}

const isPage = (el: Element) => el === el.ownerDocument.scrollingElement || el === el.ownerDocument.documentElement;

/** Which views are scrolling to a block themselves this update, so the editor's own scroll to the caret stays out (plugin.ts). */
const aligning = new WeakSet<EditorView>();
export const alignsItself = (view: EditorView) => aligning.has(view);

/** The index of the caret's top-level block (resolved by the selection already, so free). */
function blockOf(state: EditorState): number {
	const { $head, $from } = state.selection;
	// top-level-ok: Hemingway mode lights and scrolls by the page's own blocks
	return $head.depth > 0 ? $head.index(0) : $from.index(0);
}

/** The settle pass: once more after the page has laid out (fonts, pictures) on turning on. */
const SETTLE_MS = 280;

const nextFrame = (f: () => void): number => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(f) : (setTimeout(f, 16) as unknown as number));
const cancelFrame = (id: number) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id));

export class AnchorView {
	private scroller: Element | null = null;
	private wheelOn: Element | null = null;
	private frame = 0;
	private settle = 0;
	private sized: ResizeObserver | null = null;
	private sizedOn: Element | null = null;
	/** Where the room's sizes are set: the page holding the editor (`data-pm-page`), else the editor. */
	private roomOn: HTMLElement | null = null;

	constructor(
		private view: EditorView,
		private read: Read,
	) {
		this.update(view, null);
	}

	update(view: EditorView, prev: EditorState | null) {
		this.view = view;
		aligning.delete(view);
		const now = this.read(view.state);
		const before = prev ? this.read(prev) : null;
		this.lockWheel(!!now.options && !now.options.navigation);
		this.watchRoom(!!now.options);
		if (!now.options) return this.cancel();
		const line = now.options.anchor;
		if (!before?.options || line !== before.options.anchor) {
			// Just turned on: line up now, again once the room has been laid out, and once more when the page has settled.
			this.cancel();
			this.sync(false, line);
			this.frame = nextFrame(() => ((this.frame = 0), this.sync(false, line)));
			this.settle = setTimeout(() => {
				this.settle = 0;
				const options = this.read(this.view.state).options;
				if (options) this.sync(false, options.anchor);
			}, SETTLE_MS) as unknown as number;
			return;
		}
		if (prev && prev.doc === view.state.doc && prev.selection.eq(view.state.selection)) return;
		const moved = !prev || blockOf(prev) !== blockOf(view.state);
		// Line off: only a move to another block scrolls, bringing that block to the anchor.
		if (!line && !moved) return;
		if (moved) aligning.add(view);
		this.sync(moved, line);
	}

	destroy() {
		this.cancel();
		this.lockWheel(false);
		this.watchRoom(false);
	}

	private cancel() {
		if (this.frame) cancelFrame(this.frame);
		this.frame = 0;
		if (this.settle) clearTimeout(this.settle);
		this.settle = 0;
	}

	/** The room above and below the text: 40% and 60% of the scroller's height, kept as it resizes. */
	private readonly measureRoom = () => {
		const scroller = this.scrollerFor();
		const height = isPage(scroller) ? window.innerHeight : scroller.clientHeight;
		if (!height) return;
		const { style } = this.roomOn ?? (this.view.dom as HTMLElement);
		style.setProperty('--pm-hw-room', `${Math.round(height * ANCHOR)}px`);
		style.setProperty('--pm-hw-room-end', `${Math.round(height * (1 - ANCHOR))}px`);
	};

	private watchRoom(on: boolean) {
		if (on === !!this.sizedOn) return;
		if (on) {
			const scroller = this.scrollerFor();
			this.sizedOn = scroller;
			const page = this.view.dom.parentElement?.closest(`[${HEMINGWAY_PAGE_ATTR}]`);
			this.roomOn = page instanceof HTMLElement ? page : (this.view.dom as HTMLElement);
			if (this.roomOn !== this.view.dom) this.roomOn.classList.add(PAGE_CLASS);
			this.measureRoom();
			if (isPage(scroller)) window.addEventListener('resize', this.measureRoom);
			else if (typeof ResizeObserver === 'function') {
				this.sized = new ResizeObserver(this.measureRoom);
				this.sized.observe(scroller);
			}
		} else {
			if (this.sizedOn && isPage(this.sizedOn)) window.removeEventListener('resize', this.measureRoom);
			this.sized?.disconnect();
			this.sized = null;
			this.sizedOn = null;
			const room = this.roomOn ?? (this.view.dom as HTMLElement);
			room.classList.remove(PAGE_CLASS);
			room.style.removeProperty('--pm-hw-room');
			room.style.removeProperty('--pm-hw-room-end');
			this.roomOn = null;
		}
	}

	/** Found once: the editor doesn't move to another scroller while it lives. */
	private scrollerFor(): Element {
		if (!this.scroller || !this.scroller.isConnected) this.scroller = scrollerOf(this.view.dom);
		return this.scroller;
	}

	/**
	 * Moves the scroller so the caret's line sits on the anchor, or (`line` off) the middle of the
	 * caret's top-level block.
	 */
	private sync(smooth: boolean, line = true) {
		const { view } = this;
		let coords: { top: number; bottom: number };
		try {
			coords = line ? view.coordsAtPos(view.state.selection.head) : this.blockBox();
		} catch {
			return;
		}
		const scroller = this.scrollerFor();
		const page = isPage(scroller);
		const top = page ? 0 : scroller.getBoundingClientRect().top + scroller.clientTop;
		const height = page ? window.innerHeight : scroller.clientHeight;
		const delta = (coords.top + coords.bottom) / 2 - (top + height * ANCHOR);
		if (Math.abs(delta) < 1) return;
		const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
		const next = Math.min(max, Math.max(0, scroller.scrollTop + delta));
		if (Math.abs(next - scroller.scrollTop) < 1) return;
		const behavior = (smooth && !reducedMotion() ? 'smooth' : 'instant') as ScrollBehavior;
		if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ top: next, behavior });
		else scroller.scrollTop = next;
	}

	/** The caret's top-level block on screen, else the caret. */
	private blockBox(): { top: number; bottom: number } {
		const { view } = this;
		const { selection } = view.state;
		// top-level-ok: Hemingway mode lights and scrolls by the page's own blocks
		const at = selection.$head.depth > 0 ? selection.$head.before(1) : selection.from;
		const dom = view.nodeDOM(at);
		if (dom instanceof Element) return dom.getBoundingClientRect();
		return view.coordsAtPos(selection.head);
	}

	private readonly onWheel = (event: Event) => event.preventDefault();

	/** With navigation locked the wheel doesn't scroll the editor's scroller. */
	private lockWheel(on: boolean) {
		if (on === !!this.wheelOn) return;
		if (on) {
			this.wheelOn = this.scrollerFor();
			this.wheelOn.addEventListener('wheel', this.onWheel, { passive: false });
		} else {
			this.wheelOn!.removeEventListener('wheel', this.onWheel);
			this.wheelOn = null;
		}
	}
}
