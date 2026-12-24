/**
 * The drag gesture: a press that becomes a drag once it moves a few pixels (else it's a click),
 * scrolling a container when the drag nears its edge, and where a drop lands among siblings.
 */
import { LONG_PRESS_MS, LONG_PRESS_SLOP } from './long-press'
import './drag.css'

export { LONG_PRESS_MS, LONG_PRESS_SLOP }

export type DragOptions = {
	/** How far (px) the pointer must move before the press is a drag. 0 drags at once. Default 4. */
	slop?: number
	/** Once, when the press becomes a drag (lift the ghost here). */
	start?: () => void
	/** On every move once dragging, and again each frame the scroller auto-scrolls. */
	move: (ev: PointerEvent) => void
	/**
	 * On release, cancel or the window losing focus, with whether the press became a drag. Esc
	 * during a drag ends it with `cancelled`: take the ghost and line away and put back anything
	 * `move` changed, but don't drop.
	 */
	end: (dragged: boolean, ev: PointerEvent, cancelled: boolean) => void
	/** Scrolled while the drag is held near one of its edges. */
	scroller?: HTMLElement | null
	/**
	 * Touch only: the finger must rest a moment (LONG_PRESS_MS) before it can drag, so a swipe
	 * stays the page's scroll (the press ends, `cancelled`). `true`, or what a long press does (open
	 * a menu), which may return how to undo it when the held finger then moves and drags. A long
	 * press let go without dragging isn't a click: `end` gets `cancelled`. Mouse and pen presses
	 * drag as without it. The press's element needs `holdsTouch` on it or an ancestor.
	 */
	hold?: boolean | (() => void | (() => void))
}

/** The touches a held press is following: while one is, the browser's scroll is kept off. */
let holding = 0
const keepStill = (ev: TouchEvent) => {
	if (holding && ev.cancelable) ev.preventDefault()
}

/**
 * Attach to the area whose presses hold to drag (`DragOptions.hold`): a list, a board. A browser
 * only lets a press stop its scroll from a touch listener that was there when the touch began, so
 * the area keeps one; it does nothing until a held press is being followed. On a touch screen the
 * area's text isn't selected by a long press, nor its links and pictures given the system's callout.
 */
export function holdsTouch(el: HTMLElement) {
	el.addEventListener('touchmove', keepStill, { passive: false })
	// Its styles keep the system's text callout and selection off a long press (drag.css).
	el.setAttribute('data-holds-touch', '')
	return () => {
		el.removeEventListener('touchmove', keepStill)
		el.removeAttribute('data-holds-touch')
	}
}

/**
 * Follow a press from its `pointerdown`: calls `move` once the pointer has moved past `slop` px,
 * then on every move; calls `end` with whether it dragged, so a press that never moved can still
 * be the click. While dragging near an edge of `scroller` it scrolls it. A drag that ends over a
 * button doesn't also click it. Esc cancels a drag (`end` gets `cancelled`), and doesn't reach
 * anything else (a popover the drag is in stays open); so does the browser taking the press
 * (`pointercancel`, as a touch that starts a scroll does). With `hold`, a touch drags only once
 * it has been held still a moment.
 */
export function dragFrom(e: PointerEvent, opts: DragOptions) {
	const touch = !!opts.hold && e.pointerType === 'touch'
	const slop = touch ? LONG_PRESS_SLOP : (opts.slop ?? 4)
	const x0 = e.clientX
	const y0 = e.clientY
	/** A touch that must be held first: whether it has been (until then it's a scroll or a tap). */
	let held = !touch
	let undoHold: void | (() => void)
	let timer: ReturnType<typeof setTimeout> | undefined
	if (touch) {
		timer = setTimeout(() => {
			held = true
			holding++
			if (typeof opts.hold === 'function') undoHold = opts.hold()
		}, LONG_PRESS_MS)
		// The browser's own long press (Android's contextmenu) would open a second menu.
		window.addEventListener('contextmenu', ownPress, true)
	}
	let dragging = slop === 0 && held
	if (dragging) opts.start?.()
	let last = e
	let raf = 0
	const auto = () => {
		const s = opts.scroller
		if (s && dragging) {
			const r = s.getBoundingClientRect()
			const edge = 36
			// Across, the zone is wider (a quarter of the scroller, up to 80px) and the speed grows
			// toward the edge: a card dragged toward a side pane brings the columns behind it into view
			// before the pointer reaches the pane, and keeps going while it's over it.
			const edgeX = Math.min(80, r.width / 4)
			const dy = last.clientY < r.top + edge + 34 ? -1 : last.clientY > r.bottom - edge ? 1 : 0
			const into = last.clientX < r.left + edgeX ? last.clientX - (r.left + edgeX) : last.clientX > r.right - edgeX ? last.clientX - (r.right - edgeX) : 0
			const dx = into && s.scrollWidth > s.clientWidth ? Math.sign(into) * Math.min(1, Math.abs(into) / edgeX) * 2 : 0
			if (dx || dy) {
				s.scrollBy(Math.round(dx * 14) || Math.sign(dx), dy * 14)
				opts.move(last)
			}
		}
		raf = requestAnimationFrame(auto)
	}
	raf = requestAnimationFrame(auto)
	const move = (ev: PointerEvent) => {
		last = ev
		if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < slop) return
		// Moved before it was held: a swipe, the page's scroll.
		if (!held) {
			stop()
			opts.end(false, ev, true)
			return
		}
		if (!dragging) {
			dragging = true
			if (typeof undoHold === 'function') undoHold()
			opts.start?.()
		}
		opts.move(ev)
	}
	const stop = () => {
		clearTimeout(timer)
		if (touch && held) holding--
		held = false
		window.removeEventListener('contextmenu', ownPress, true)
		cancelAnimationFrame(raf)
		window.removeEventListener('pointermove', move)
		window.removeEventListener('pointerup', up)
		window.removeEventListener('pointercancel', cancel)
		window.removeEventListener('blur', blur)
		window.removeEventListener('keydown', key, true)
	}
	const up = (ev: PointerEvent) => {
		// Let go after a long press, without dragging: the long press was the gesture, not a click.
		const pressedLong = touch && held && !dragging
		stop()
		if (dragging || pressedLong) swallowClick()
		opts.end(dragging, ev, pressedLong)
	}
	// The browser took the touch (a scroll began, the system's gesture): nothing drops, nothing clicks.
	const cancel = (ev: PointerEvent) => {
		stop()
		opts.end(dragging, ev, true)
	}
	const blur = () => up(last)
	const key = (ev: KeyboardEvent) => {
		if (ev.key !== 'Escape' || !dragging) return
		ev.preventDefault()
		ev.stopImmediatePropagation()
		stop()
		// The button is still down: its release mustn't click what it's over.
		window.addEventListener('pointerup', swallowClick, { once: true })
		opts.end(true, last, true)
	}
	window.addEventListener('pointermove', move)
	window.addEventListener('pointerup', up)
	window.addEventListener('pointercancel', cancel)
	window.addEventListener('blur', blur)
	window.addEventListener('keydown', key, true)
}

function ownPress(ev: Event) {
	ev.preventDefault()
	ev.stopImmediatePropagation()
}

/** A drag that ends over a button mustn't also click it. */
function swallowClick() {
	const stop = (ev: Event) => {
		ev.stopPropagation()
		ev.preventDefault()
	}
	window.addEventListener('click', stop, { capture: true, once: true })
	setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0)
}

/** Where a drop lands among `els` along an axis: the index of the first whose middle is past the pointer (`els.length` after the last). */
export function dropIndex(els: HTMLElement[], at: number, axis: 'x' | 'y') {
	for (let i = 0; i < els.length; i++) {
		const r = els[i].getBoundingClientRect()
		const mid = axis === 'x' ? r.left + r.width / 2 : r.top + r.height / 2
		if (at < mid) return i
	}
	return els.length
}
