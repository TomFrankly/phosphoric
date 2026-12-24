/**
 * FLIP for layout that changes once: measure where things are, let the layout change to its final
 * state in one step, then slide whatever moved from its old place with a transform. Every frame of
 * the motion is compositing only (design rules, motion), unlike animating width, height or top.
 *
 * - Animates the `translate` property (not `transform`), so an element's own transform is kept.
 * - Rects are screen px; `translate` is layout px. Inside the popup card (CLAUDE.md, popup scale)
 *   the two differ, so every delta is divided by the card's scale (`layoutScale`).
 */
import { motionReduced } from './reduced'

/** The motion tokens `--parasol-ease-in` / `--parasol-ease-out`; `resolveEasing` reads them from the element. */
export const EASE_IN = 'var(--parasol-ease-in)'
export const EASE_OUT = 'var(--parasol-ease-out)'
const EASE_FALLBACK: Record<string, string> = {
	'--parasol-ease-in': 'cubic-bezier(.3,0,.2,1)',
	'--parasol-ease-out': 'cubic-bezier(.4,0,.6,1)',
}

/** Web Animations available, and neither the OS nor the app (`setMotion('reduced')`) asks for reduced motion. */
export function motionEnabled(): boolean {
	if (
		typeof Element === 'undefined' ||
		typeof Element.prototype.animate !== 'function' ||
		typeof window === 'undefined'
	)
		return false
	return !motionReduced()
}

/** Screen px per layout px around `el` (the popup card's scale; 1 elsewhere). */
export function layoutScale(el: Element): number {
	const card = el.closest<HTMLElement>('.parasol-popup-scale')
	if (!card || !card.offsetWidth) return 1
	const scale = card.getBoundingClientRect().width / card.offsetWidth
	return Number.isFinite(scale) && scale > 0 ? Math.round(scale * 100) / 100 : 1
}

export type Place = { left: number; top: number }

export function placesOf(els: Iterable<HTMLElement>): Map<HTMLElement, Place> {
	const out = new Map<HTMLElement, Place>()
	for (const el of els) {
		const r = el.getBoundingClientRect()
		out.set(el, { left: r.left, top: r.top })
	}
	return out
}

/**
 * Slides every element in `before` from its old place to where it is now. Returns the animations
 * (cancel them to stop). Elements that did not move are left alone.
 */
export function playFlip(
	before: Map<HTMLElement, Place>,
	options: {
		duration: number
		easing?: string
		axis?: 'x' | 'y' | 'both'
		/**
		 * Elements inside the movers that go straight to their new place instead (`placesOf` before
		 * the change): each gets the opposite of its mover's slide on the same timing, so on screen it
		 * moves only as far as its own layout moved. A pane past the one that changed, which kept its
		 * place, stays exactly still while what's beside it slides.
		 */
		hold?: Map<HTMLElement, Place>
	},
): Animation[] {
	const animations: Animation[] = []
	const axis = options.axis ?? 'both'
	// Every delta is read before any animation starts, so a held element's is its layout's alone.
	const deltas = (from: Map<HTMLElement, Place>) => {
		const out = new Map<HTMLElement, { dx: number; dy: number }>()
		for (const [el, old] of from) {
			if (!el.isConnected) continue
			const now = el.getBoundingClientRect()
			const k = layoutScale(el)
			out.set(el, { dx: axis === 'y' ? 0 : (old.left - now.left) / k, dy: axis === 'x' ? 0 : (old.top - now.top) / k })
		}
		return out
	}
	const moves = deltas(before)
	const holds = options.hold ? deltas(options.hold) : new Map<HTMLElement, { dx: number; dy: number }>()
	const slide = (el: HTMLElement, dx: number, dy: number) => {
		if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
		animations.push(
			el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], {
				duration: options.duration,
				easing: resolveEasing(el, options.easing ?? EASE_IN),
			}),
		)
	}
	for (const [el, d] of moves) slide(el, d.dx, d.dy)
	for (const [el, own] of holds) {
		let dx = own.dx
		let dy = own.dy
		let mover: HTMLElement | null = null
		for (const [m, d] of moves) {
			if (m === el || !m.contains(el) || (Math.abs(d.dx) < 0.5 && Math.abs(d.dy) < 0.5)) continue
			dx -= d.dx
			dy -= d.dy
			mover = m
		}
		const before = animations.length
		slide(el, dx, dy)
		if (mover && animations.length > before) uncrop(el, mover, Math.max(Math.abs(dx), Math.abs(dy)), animations[animations.length - 1])
	}
	return animations
}

/**
 * A held element sticks out of its mover's box while the mover slides. A crop between them
 * (`overflow: clip`, DocGroups') would cut it, so it lets that much more show for the motion's
 * length (`overflow-clip-margin`: paint only, the layout doesn't change).
 */
function uncrop(el: HTMLElement, mover: HTMLElement, by: number, motion: Animation) {
	const crops: [HTMLElement, string][] = []
	for (let a = el.parentElement; a && a !== mover; a = a.parentElement) {
		const style = getComputedStyle(a)
		if (style.overflowX !== 'clip' && style.overflowY !== 'clip') continue
		crops.push([a, a.style.overflowClipMargin])
		a.style.overflowClipMargin = `${Math.ceil(by)}px`
	}
	if (!crops.length) return
	const put = () => {
		for (const [a, was] of crops) a.style.overflowClipMargin = was
	}
	motion.finished.then(put, put)
}

/**
 * Runs `change` (a state change that has applied by the time `settle` returns, e.g. toggling a
 * class), then slides `movers` from where they were. For changes made in plain DOM code; Svelte
 * state needs `await tick()` as `settle`.
 */
export async function flip(
	movers: Iterable<HTMLElement>,
	change: () => void | Promise<void>,
	options: { duration: number; easing?: string; axis?: 'x' | 'y' | 'both' },
): Promise<void> {
	const list = [...movers]
	if (options.duration <= 0 || !motionEnabled()) {
		await change()
		return
	}
	const before = placesOf(list)
	await change()
	playFlip(before, options)
}

/**
 * A pane whose top edge moved up (it grew at the top) shows only what was already visible at first
 * and uncovers the rest with a clip-path, bottom edge fixed. `oldTop` is the pane's screen-px top
 * before the layout change. The pane is laid out at its final size once.
 */
export function revealFromTop(
	el: HTMLElement,
	oldTop: number,
	options: { duration: number; easing?: string },
): Animation | null {
	if (options.duration <= 0 || !motionEnabled()) return null
	const grew = (oldTop - el.getBoundingClientRect().top) / layoutScale(el)
	if (grew < 0.5) return null
	return el.animate(
		[{ clipPath: `inset(${grew}px 0 0 0)` }, { clipPath: 'inset(0 0 0 0)' }],
		{ duration: options.duration, easing: resolveEasing(el, options.easing ?? EASE_IN) },
	)
}

/** An easing, or `var(--name)` read from the element (a spring token's `linear(...)`). */
export function resolveEasing(node: Element, easing: string): string {
	const m = /^var\((--[\w-]+)\)$/.exec(easing.trim())
	if (!m) return easing
	return getComputedStyle(node).getPropertyValue(m[1]!).trim() || EASE_FALLBACK[m[1]!] || EASE_FALLBACK['--parasol-ease-in']!
}

export type ResizeSnapshot = { size: number; places: Map<HTMLElement, Place>; axis: 'x' | 'y' }

const sizeOf = (node: HTMLElement, axis: 'x' | 'y') => {
	const r = node.getBoundingClientRect()
	return (axis === 'x' ? r.width : r.height) / layoutScale(node)
}

/**
 * Before a pane's size changes in one step (a class or style flips): its size along `axis` in layout
 * px and where what follows it is. Pair with `playResize` once the DOM has the final layout.
 */
export function snapshotResize(node: HTMLElement, followers: HTMLElement[], axis: 'x' | 'y' = 'y'): ResizeSnapshot {
	return { size: sizeOf(node, axis), places: placesOf(followers), axis }
}

/**
 * Plays a pane's size change without animating its size: the pane is already at its final size,
 * what follows slides from its old place (transform), and the pane is uncovered (growing) or
 * covered (shrinking) with a clip-path. A shrinking pane is held at its old size with a matching
 * negative end margin for the length of the motion, so its content stays to be clipped.
 */
export function playResize(
	node: HTMLElement,
	snap: ResizeSnapshot,
	options: { duration: number; easing?: string },
): Animation[] {
	if (options.duration <= 0 || !motionEnabled()) return []
	const { axis } = snap
	const delta = sizeOf(node, axis) - snap.size
	if (Math.abs(delta) < 0.5) return []
	const easing = resolveEasing(node, options.easing ?? (delta > 0 ? EASE_IN : EASE_OUT))
	const hidden = (px: number) => (axis === 'x' ? `inset(0 ${px}px 0 0)` : `inset(0 0 ${px}px 0)`)
	const animations: Animation[] = []
	if (delta < 0) {
		const dim = axis === 'x' ? 'width' : 'height'
		const end = axis === 'x' ? 'marginRight' : 'marginBottom'
		const { [dim]: size, [end]: margin } = node.style
		node.style[dim] = `${snap.size}px`
		node.style[end] = `calc(${margin || '0px'} + ${delta}px)`
		// The clip holds its last frame until the size is put back: an animation that ended a frame
		// before the restore (on the compositor) would show the pane whole at its old size, over what follows.
		const hide = node.animate([{ clipPath: hidden(0) }, { clipPath: hidden(-delta) }], { duration: options.duration, easing, fill: 'forwards' })
		const restore = () => {
			node.style[dim] = size
			node.style[end] = margin
			hide.cancel()
		}
		hide.finished.then(restore, restore)
		animations.push(hide)
	} else {
		animations.push(node.animate([{ clipPath: hidden(delta) }, { clipPath: hidden(0) }], { duration: options.duration, easing }))
	}
	// A pane that doesn't scroll now gets no scrollbar while the followers slide past its end.
	const scroller = scrollParent(node, axis)
	const overflow = axis === 'x' ? 'overflowX' : 'overflowY'
	if (scroller && (axis === 'x' ? scroller.scrollWidth <= scroller.clientWidth : scroller.scrollHeight <= scroller.clientHeight)) {
		const was = scroller.style[overflow]
		scroller.style[overflow] = 'hidden'
		const back = () => (scroller.style[overflow] = was)
		queueMicrotask(() => Promise.all(animations.map((a) => a.finished)).then(back, back))
	}
	// The followers' places are measured after the margin above, so they slide to where they end up.
	animations.push(...playFlip(snap.places, { duration: options.duration, easing, axis }))
	return animations
}

/** The nearest ancestor that scrolls along `axis` (overflow auto or scroll). */
function scrollParent(node: HTMLElement, axis: 'x' | 'y'): HTMLElement | null {
	for (let el = node.parentElement; el && el !== document.body; el = el.parentElement) {
		const o = getComputedStyle(el)[axis === 'x' ? 'overflowX' : 'overflowY']
		if (o === 'auto' || o === 'scroll') return el
	}
	return null
}

/** A duration token (`--parasol-duration-base`) in ms as `el` sees it; 0 under reduced motion. */
export function tokenMs(el: Element, name: string): number {
	const v = getComputedStyle(el).getPropertyValue(name).trim()
	const n = parseFloat(v)
	return Number.isFinite(n) ? (v.endsWith('ms') ? n : n * 1000) : 0
}

/** `--parasol-duration-reveal` in ms as `el` sees it (0 under reduced motion); 150 where the token isn't loaded. */
export function revealMs(el: Element): number {
	return getComputedStyle(el).getPropertyValue('--parasol-duration-reveal').trim() ? tokenMs(el, '--parasol-duration-reveal') : 150
}
