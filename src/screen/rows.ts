/**
 * Scrolling by rows, as a terminal does. Every block of the page is a whole number of rows tall
 * (screen.css, `--row`), so a scroll that moves by whole rows never leaves a line cut in half.
 */

/** Turns a wheel's pixels into whole rows, keeping what is left over for its next turn. */
export class Rows {
	#rest = 0
	#last = 0

	/** How many rows to move by, now that the wheel has turned `delta` pixels. */
	turn(delta: number, row: number, now: number): number {
		// What was left over belongs to the same movement, not to one a moment later or the other way.
		if (now - this.#last > 250 || delta * this.#rest < 0) this.#rest = 0
		this.#last = now
		this.#rest += delta
		const rows = Math.trunc(this.#rest / row) + 0 // (never -0)
		this.#rest -= rows * row
		return rows
	}
}

const movesOwn = (el: Element, delta: number) => {
	if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) return false
	return delta < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1
}

/** Makes an element scroll by rows while `on()`. Its `--row` is read as it scrolls, so it can change. */
export const byRows = (on: () => boolean) => (scroller: HTMLElement) => {
	const rows = new Rows()
	const height = () => parseFloat(getComputedStyle(scroller).getPropertyValue('--row-px')) || 24
	const wheel = (e: WheelEvent) => {
		if (!on() || e.ctrlKey || e.metaKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
		// Something inside that scrolls by itself (a tall code block) goes first.
		for (let el = e.target as Element | null; el && el !== scroller; el = el.parentElement) if (movesOwn(el, e.deltaY)) return
		e.preventDefault()
		const row = height()
		const by = rows.turn(e.deltaY * [1, row, scroller.clientHeight][e.deltaMode], row, e.timeStamp)
		if (by) scroller.scrollTop = (Math.round(scroller.scrollTop / row) + by) * row
	}
	// Scrolled another way (the scrollbar, a finger, the caret): it settles on the nearest row.
	const settle = () => {
		if (!on()) return
		const row = height()
		const at = Math.round(scroller.scrollTop / row) * row
		if (Math.abs(at - scroller.scrollTop) >= 1) scroller.scrollTop = at
	}
	scroller.addEventListener('wheel', wheel, { passive: false })
	scroller.addEventListener('scrollend', settle)
	return () => {
		scroller.removeEventListener('wheel', wheel)
		scroller.removeEventListener('scrollend', settle)
	}
}
