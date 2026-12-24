/**
 * One grip drag once it has started moving: the source blocks stay
 * highlighted, the ghost follows the pointer, the drop line shows where they'd land and at what
 * depth, the page scrolls near its edges, Alt copies instead of moving (checked on every move and
 * key), Escape, the window losing focus or the pointer leaving the window calls it off.
 * `drop()` lands it as one change.
 *
 * Grip tooltips stay hidden while it runs and for TIP_REST after (the `drag-drop-active` class on
 * the body, which shellTooltip honours), so the grip that ends up under the pointer doesn't pop
 * its tooltip the moment the blocks land.
 *
 * The ghost, depth by x, quotes and Alt are in ghost.ts, target.ts and drop.ts.
 */
import type { EditorView } from 'prosemirror-view';
import { dropBlocks } from './drop';
import { scrollerOf } from './geometry';
import { DragGhost } from './ghost';
import { showSources } from './sources';
import { findDrop, type DropSpot } from './target';

/** How close to the scroller's edge a drag starts scrolling it, and how fast at the edge. */
const SCROLL_EDGE = 50;
const SCROLL_SPEED = 20;
/** How long tooltips stay away after a drop. */
export const TIP_REST = 400;
const ACTIVE = 'drag-drop-active';
let tipTimer = 0;

export class BlockDrag {
	private ghost: DragGhost;
	private spot: DropSpot | null = null;
	private x: number;
	private y: number;
	private copy = false;
	private scrolling = 0;
	private ended = false;

	constructor(
		private view: EditorView,
		private host: HTMLElement,
		private line: HTMLElement,
		/** The dragged blocks (their starts, with the blocks nested under them, in one container) and where the press started. */
		readonly set: number[],
		readonly boxed: boolean,
		private startX: number,
		alt: boolean,
		private onCancel: () => void,
	) {
		this.x = startX;
		this.y = 0;
		host.classList.add('pm-dragging');
		clearTimeout(tipTimer);
		document.body.classList.add(ACTIVE);
		this.sources(true);
		this.ghost = new DragGhost(view, host, set);
		this.setCopy(alt);
		window.addEventListener('keydown', this.key, true);
		window.addEventListener('keyup', this.key, true);
		window.addEventListener('blur', this.away);
		document.addEventListener('mouseout', this.leave);
	}

	/**
	 * The window lost focus (⌘-Tab mid-drag) or the pointer left it: the release would happen where
	 * the page can't see it, and the drag would stay stuck to the pointer on the way back, so it's
	 * called off.
	 */
	private away = () => this.onCancel();
	private leave = (e: MouseEvent) => {
		if (!e.relatedTarget) this.onCancel();
	};

	/** The pointer moved (client coordinates); `alt` when the event says Alt is down. */
	move(x: number, y: number, alt = this.copy) {
		this.x = x;
		this.y = y;
		this.setCopy(alt);
		this.ghost.moveTo(x, y);
		this.place();
		this.autoScroll();
	}

	private setCopy(on: boolean) {
		if (on === this.copy) return;
		this.copy = on;
		this.ghost.copy = on;
		this.host.classList.toggle('is-copying', on);
	}

	private place() {
		this.spot = findDrop(this.view, this.set, { x: this.x, y: this.y, dx: this.x - this.startX, copy: this.copy });
		const line = this.spot?.line;
		this.line.hidden = !line;
		if (!line) return;
		const box = this.host.getBoundingClientRect();
		this.line.style.top = `${Math.round(line.top - box.top - 1)}px`;
		this.line.style.left = `${Math.round(line.left - box.left)}px`;
		this.line.style.width = `${Math.round(line.width)}px`;
		// Upright beside a block or a column, else the stylesheet's 2px.
		this.line.style.height = line.height ? `${Math.round(line.height)}px` : '';
	}

	/** Alt pressed or let go mid-drag: the line and the ghost's badge follow; Escape calls the drag off. */
	private key = (e: KeyboardEvent) => {
		if (e.key === 'Escape' && e.type === 'keydown') {
			e.preventDefault();
			e.stopPropagation();
			this.onCancel();
			return;
		}
		if (e.key !== 'Alt') return;
		this.setCopy(e.type === 'keydown');
		this.place();
	};

	/** Scrolls the page while the pointer is near its top or bottom edge. */
	private autoScroll() {
		cancelAnimationFrame(this.scrolling);
		const scroller = scrollerOf(this.host);
		const area = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
		const y = this.y;
		const speed = y < area.top + SCROLL_EDGE ? -SCROLL_SPEED * (1 - Math.max(0, y - area.top) / SCROLL_EDGE) : y > area.bottom - SCROLL_EDGE ? SCROLL_SPEED * (1 - Math.max(0, area.bottom - y) / SCROLL_EDGE) : 0;
		if (!speed) return;
		this.scrolling = requestAnimationFrame(() => {
			if (scroller) scroller.scrollTop += speed;
			else window.scrollBy(0, speed);
			this.move(this.x, this.y);
		});
	}

	/** Lands the blocks where the line is, as one change. True if anything changed. `focus`: the page is typed in next (a finger's drag leaves the keyboard down). */
	drop(focus = true): boolean {
		const target = this.spot?.target;
		// First, as it clears the highlight in a change of its own.
		this.end();
		const tr = target && dropBlocks(this.view.state, this.set, target, { copy: this.copy, select: this.boxed });
		if (!tr) return false;
		this.view.dispatch(tr);
		if (focus) this.view.focus();
		return true;
	}

	/** Takes everything the drag drew away. */
	end() {
		if (this.ended) return;
		this.ended = true;
		cancelAnimationFrame(this.scrolling);
		this.sources(false);
		this.ghost.destroy();
		this.line.hidden = true;
		this.host.classList.remove('pm-dragging', 'is-copying');
		window.removeEventListener('keydown', this.key, true);
		window.removeEventListener('keyup', this.key, true);
		window.removeEventListener('blur', this.away);
		document.removeEventListener('mouseout', this.leave);
		clearTimeout(tipTimer);
		tipTimer = window.setTimeout(() => document.body.classList.remove(ACTIVE), TIP_REST);
	}

	/** The source blocks' highlight. */
	private sources(on: boolean) {
		showSources(this.view, on ? this.set : []);
	}
}
