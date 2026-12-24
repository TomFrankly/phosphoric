/**
 * Scrolling to a place in a page that may still move. Pictures without a size are 0 px tall until they load, so every picture
 * above the target that loads during or after the scroll pushes it further down: a jump from the
 * table of contents landed thousands of pixels off on a page full of pictures.
 *
 * `scrollToSettled` scrolls so the target sits `offset` px from the top of the scroll area, then
 * keeps it there each time the content changes height, until the reader scrolls by hand, another
 * jump starts, or `holdMs` passes. The scroll area is the window or any scrolling element (a pane).
 */

export type SettleOptions = {
	/** The target's top in the view (getBoundingClientRect().top), read fresh each time; null once it's gone. */
	top: () => number | null
	/** Where the target lands, in px from the top of the scroll area. */
	offset: number
	/** The element whose height changes move the target (the page's content). */
	root: Element
	/** What scrolls: the window (the default) or a scrolling element. */
	scroller?: Element | Window
	smooth: boolean
	holdMs?: number
}

let current: (() => void) | null = null

/** Input that means the reader is scrolling on their own. */
const USER_SCROLL = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const

const isWindow = (s: Element | Window): s is Window => 'scrollY' in s && 'document' in s

export function scrollToSettled({ top, offset, root, scroller, smooth, holdMs = 6000 }: SettleOptions): () => void {
	current?.()
	const doc = root.ownerDocument
	const win = doc.defaultView ?? window
	const area = scroller ?? win
	/** The scroll area's top in the view, and how far it's scrolled. */
	const frame = () => (isWindow(area) ? { at: 0, scrolled: area.scrollY } : { at: area.getBoundingClientRect().top, scrolled: area.scrollTop })
	const goal = () => {
		const at = top()
		if (at === null) return null
		const f = frame()
		return at - f.at + f.scrolled - offset
	}
	const first = goal()
	if (first === null) return () => {}
	let moving = smooth
	area.scrollTo({ top: first, behavior: smooth ? 'smooth' : 'auto' })

	let raf = 0
	let stopped = false
	const realign = () => {
		raf = 0
		const next = goal()
		if (next === null) return
		if (Math.abs(next - frame().scrolled) < 1 && !moving) return
		// A smooth scroll still on its way retargets; once it has arrived, hold in place.
		area.scrollTo({ top: next, behavior: moving ? 'smooth' : 'auto' })
	}
	const schedule = () => {
		if (!raf && !stopped) raf = win.requestAnimationFrame(realign)
	}
	const onScrollEnd = () => {
		if (!moving) return
		moving = false
		schedule()
	}
	const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null
	observer?.observe(root)
	area.addEventListener('scrollend', onScrollEnd)
	const timer = win.setTimeout(() => stop(), holdMs)
	const onUser = (event: Event) => {
		if (event instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return
		stop()
	}
	for (const type of USER_SCROLL) win.addEventListener(type, onUser, { capture: true, passive: true })

	function stop() {
		if (current !== stop) return
		current = null
		stopped = true
		observer?.disconnect()
		win.cancelAnimationFrame(raf)
		win.clearTimeout(timer)
		area.removeEventListener('scrollend', onScrollEnd)
		for (const type of USER_SCROLL) win.removeEventListener(type, onUser, { capture: true })
	}
	current = stop
	return stop
}
