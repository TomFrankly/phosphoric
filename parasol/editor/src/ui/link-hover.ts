/**
 * When the link card shows (LinkHoverCard.svelte draws it): 400ms after the pointer comes to
 * rest on a link, and until 200ms after it has left both the link and the card, so the pointer can
 * cross the gap onto the card. Not for the link the caret is in (the format bar shows that one);
 * gone when the page is typed in, pressed or scrolled.
 *
 * A plain controller, so it is tested without layout.
 */
import type { EditorView } from 'prosemirror-view';
import { linkAround } from '../extensions/link';

/** How long the pointer rests on a link before its card shows, and how long the card stays after it leaves. */
export const SHOW_AFTER = 400;
export const HIDE_AFTER = 200;

/** The link a card is for: its element, address and range in the page. */
export interface HoveredLink {
	anchor: HTMLAnchorElement;
	href: string;
	from: number;
	to: number;
}

export interface LinkHover {
	/** The pointer came onto the card: it stays. */
	enter(): void;
	/** The pointer left the card: it goes after HIDE_AFTER unless the pointer comes back. */
	leave(): void;
	/** Hides the card now. */
	hide(): void;
	destroy(): void;
}

export function linkHover(view: EditorView, onchange: (link: HoveredLink | null) => void): LinkHover {
	let showTimer: ReturnType<typeof setTimeout> | undefined;
	let hideTimer: ReturnType<typeof setTimeout> | undefined;
	let pending: HTMLAnchorElement | null = null;
	let current: HoveredLink | null = null;

	const clearShow = () => {
		clearTimeout(showTimer);
		showTimer = undefined;
		pending = null;
	};
	const clearHide = () => {
		clearTimeout(hideTimer);
		hideTimer = undefined;
	};
	function hide() {
		clearShow();
		clearHide();
		if (!current) return;
		current = null;
		onchange(null);
	}
	const scheduleHide = () => {
		if (current && !hideTimer) hideTimer = setTimeout(hide, HIDE_AFTER);
	};

	function show(anchor: HTMLAnchorElement) {
		if (!anchor.isConnected || view.isDestroyed) return;
		let pos: number;
		try {
			pos = view.posAtDOM(anchor, 0);
		} catch {
			return;
		}
		const href = anchor.getAttribute('href') ?? '';
		const run = linkAround(view.state, Math.min(pos + 1, view.state.doc.content.size));
		if (!run) return;
		const sel = view.state.selection;
		// The caret rests in this link: the format bar already shows its address and buttons.
		if (view.hasFocus() && sel.empty && sel.from >= run.from && sel.from <= run.to) return;
		current = { anchor, href: run.href || href, from: run.from, to: run.to };
		onchange(current);
	}

	const linkUnder = (event: Event) => {
		const a = (event.target as Element | null)?.closest?.('a[href]');
		return a instanceof HTMLAnchorElement && view.dom.contains(a) ? a : null;
	};
	const over = (event: MouseEvent) => {
		const anchor = linkUnder(event);
		if (!anchor) return;
		if (current?.anchor === anchor) return clearHide();
		if (pending === anchor) return;
		clearShow();
		pending = anchor;
		showTimer = setTimeout(() => {
			showTimer = undefined;
			pending = null;
			show(anchor);
		}, SHOW_AFTER);
	};
	const out = (event: MouseEvent) => {
		const anchor = linkUnder(event);
		if (!anchor) return;
		const next = event.relatedTarget;
		if (next instanceof Node && anchor.contains(next)) return;
		if (anchor === pending) clearShow();
		if (anchor === current?.anchor) scheduleHide();
	};

	view.dom.addEventListener('mouseover', over);
	view.dom.addEventListener('mouseout', out);
	view.dom.addEventListener('keydown', hide);
	view.dom.addEventListener('mousedown', hide);
	window.addEventListener('scroll', hide, { capture: true, passive: true });

	return {
		enter: clearHide,
		leave: scheduleHide,
		hide,
		destroy() {
			clearShow();
			clearHide();
			current = null;
			view.dom.removeEventListener('mouseover', over);
			view.dom.removeEventListener('mouseout', out);
			view.dom.removeEventListener('keydown', hide);
			view.dom.removeEventListener('mousedown', hide);
			window.removeEventListener('scroll', hide, { capture: true });
		},
	};
}
