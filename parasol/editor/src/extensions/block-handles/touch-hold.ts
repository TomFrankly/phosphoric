/**
 * Blocks under a finger. A touch screen shows no grip: holding a block lifts it, and
 *
 *   - moving then drags it, as the grip does (drag.ts);
 *   - holding on, or letting go, opens the block's menu (`onhold`), for a block with no text of its
 *     own (a picture, a video, a divider). A text block's actions are the keyboard toolbar's, whose
 *     Block options opens the same menu.
 *
 * While the text is being written, a hold on it is the system's, to select a word. A finger that
 * moves before the lift is scrolling. A tap is the block's own.
 *
 * Its touches come from touch-hold-later.ts, which loads this apart from the page.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { blockOf } from '../../model/blocks';
import { withGroupsAt } from '../block-commands';
import { BlockDrag } from './drag';
import { blockAtPoint } from './geometry';
import { showSources } from './sources';
import { LIFT_MS, type BlockHoldOptions } from './touch-hold-later';

/** How much longer it rests before the menu opens by itself. */
const MENU_MS = 350;
/** How long after its menu opened a finger that never said it left counts as gone. */
const SPENT_MS = 1000;
/** How far a finger wanders while it rests. */
const SLOP = 10;
/** Where a hold is something else's: a field being typed in, a slider being moved. */
const OWN = 'input, textarea, select, [role="slider"], [contenteditable="true"]:not(.ProseMirror), .ref-resize';

/** Whether a block holds text to write in. */
export function hasText(node: PMNode): boolean {
	if (node.isTextblock) return true;
	let found = false;
	node.descendants((n) => {
		if (n.isTextblock) found = true;
		return !found;
	});
	return found;
}

type Press = { x: number; y: number; at: number; pos: number; text: boolean };

export class TouchHold {
	private press: Press | null = null;
	private lifted = false;
	private drag: BlockDrag | null = null;
	private timer: ReturnType<typeof setTimeout> | undefined;
	/** The menu opened under the finger: what that finger does next is nobody's. */
	private spent = false;
	private locked = false;
	private unlock: ReturnType<typeof setTimeout> | undefined;

	constructor(
		private view: EditorView,
		private host: HTMLElement,
		private line: HTMLElement,
		private options: BlockHoldOptions,
	) {
		host.addEventListener('contextmenu', this.quiet, true);
		host.addEventListener('dragstart', this.quiet, true);
	}

	destroy() {
		this.cancel();
		clearTimeout(this.unlock);
		this.host.removeEventListener('contextmenu', this.quiet, true);
		this.host.removeEventListener('dragstart', this.quiet, true);
	}

	/** A touch on the page, in order. It may come late, so a hold is timed by the events' own times. */
	hear = (event: Event) => {
		if (event.type === 'contextmenu') return this.quiet(event);
		const e = event as TouchEvent;
		if (e.type === 'touchstart') return this.down(e);
		if (e.type === 'touchcancel') return this.cancel();
		if (this.press && !this.lifted && e.timeStamp - this.press.at >= LIFT_MS) {
			clearTimeout(this.timer);
			this.lift();
		}
		if (e.type === 'touchmove') this.move(e);
		else this.up(e);
	};

	private down = (e: TouchEvent) => {
		this.spent = false;
		this.cancel();
		this.free();
		const target = e.target;
		if (e.touches.length !== 1 || !this.view.editable || !(target instanceof Element) || !this.view.dom.contains(target)) return;
		const own = target.closest(OWN);
		if (own && this.view.dom.contains(own)) return;
		const { clientX: x, clientY: y } = e.touches[0];
		this.press = { x, y, at: e.timeStamp, pos: -1, text: true };
		this.timer = setTimeout(this.lift, LIFT_MS - (performance.now() - e.timeStamp));
	};

	private lift = () => {
		const { press, view } = this;
		if (!press || view.isDestroyed) return;
		const pos = blockAtPoint(view, press.x, press.y, 0);
		const node = blockOf(view.state.doc, pos) ? view.state.doc.nodeAt(pos) : null;
		const dom = node ? view.nodeDOM(pos) : null;
		const box = dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
		if (!node || !box || press.y < box.top || press.y > box.bottom) return this.cancel();
		press.pos = pos;
		press.text = hasText(node);
		if (press.text && view.hasFocus()) return this.cancel();
		this.lifted = true;
		// A page that can't be edited while the finger is down is one the system's own hold leaves alone:
		// it would select a word, or put the caret by a picture and the keyboard over it.
		if (!view.hasFocus()) {
			clearTimeout(this.unlock);
			this.locked = true;
			view.dom.contentEditable = 'false';
			this.host.classList.add('pm-locked');
		}
		this.host.classList.add('pm-held');
		showSources(view, [pos]);
		this.options.onlift?.();
		if (!press.text) this.timer = setTimeout(this.menu, MENU_MS);
	};

	private menu = () => {
		const { press } = this;
		this.spent = true;
		this.cancel();
		// Till the finger is up, which a shell's own menu may keep from the page.
		this.unlock = setTimeout(this.free, SPENT_MS);
		if (press) this.options.onhold?.({ pos: press.pos, x: press.x, y: press.y });
	};

	private move = (e: TouchEvent) => {
		if (this.spent) return this.stop(e);
		const { press } = this;
		if (!press) return;
		const { clientX: x, clientY: y } = e.touches[0];
		const far = Math.hypot(x - press.x, y - press.y) > SLOP;
		if (!this.lifted) return far ? this.cancel() : undefined;
		this.stop(e);
		if (!this.drag) {
			if (!far) return;
			clearTimeout(this.timer);
			this.drag = new BlockDrag(this.view, this.host, this.line, withGroupsAt(this.view.state.doc, [press.pos]), false, press.x, false, this.cancel);
		}
		this.drag.move(x, y, false);
	};

	private up = (e: TouchEvent) => {
		if (this.spent) {
			this.stop(e);
			return this.free();
		}
		const { press, drag, lifted } = this;
		if (!lifted || !press) return this.cancel();
		// No click follows: the block's own tap isn't meant.
		this.stop(e);
		this.drag = null;
		if (!drag) {
			if (press.text) return this.cancel();
			this.menu();
			return this.free();
		}
		// Dropped, with the keyboard as it was.
		drag.drop(this.view.hasFocus());
		this.cancel();
	};

	private stop(e: Event) {
		if (e.cancelable) e.preventDefault();
	}
	/** The browser's own menu or picture drag, while a finger is on a block. */
	private quiet = (e: Event) => {
		if (!this.lifted && !this.spent) return;
		e.preventDefault();
		e.stopPropagation();
	};

	private cancel = () => {
		clearTimeout(this.timer);
		const { drag, lifted, view } = this;
		this.press = null;
		this.drag = null;
		this.lifted = false;
		drag?.end();
		if (!lifted) return;
		this.host.classList.remove('pm-held');
		if (view.isDestroyed) return;
		showSources(view, []);
		if (!this.spent) this.free();
	};

	/** The page can be edited again. */
	private free = () => {
		clearTimeout(this.unlock);
		if (!this.locked) return;
		this.locked = false;
		this.host.classList.remove('pm-locked');
		if (!this.view.isDestroyed) this.view.dom.contentEditable = String(this.view.editable);
	};
}
