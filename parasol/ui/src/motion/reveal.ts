/**
 * `reveal`: the kit's replacement for Svelte's `slide` (design rules, motion: animate transform,
 * opacity and clip-path, never height or width; only a window column eases the room it takes). Use it as `transition:reveal`, `in:reveal` or
 * `out:reveal`.
 *
 * The element is laid out once at its full size. Then, like a property drawer:
 *  - the element is revealed with a clip-path (top edge first; left edge first for axis 'x'),
 *  - everything it pushes (the following siblings of the element and of its ancestors, up to the
 *    nearest scroller) slides from where it was with a transform (FLIP),
 * so each frame is paint and compositing only. When the element leaves, it stays in the layout with
 * a negative end margin for the length of the motion (so what follows is already in its final place)
 * and is clipped away while the followers rise with the clip's edge.
 *
 * `duration: 0`, reduced motion (the OS setting or the app's `setMotion('reduced')`, ./reduced) and
 * no Web Animations (jsdom) all mean no motion: the element appears and disappears.
 */
import { EASE_IN, EASE_OUT, layoutScale, motionEnabled, placesOf, playFlip, resolveEasing, revealMs } from './flip'

export type RevealParams = {
	duration?: number
	axis?: 'x' | 'y'
}

type Direction = 'in' | 'out' | 'both'

/** Elements that sit after `node` in its container, and after each of its ancestors, to the scroller or the desktop shell. */
export function followers(node: HTMLElement): HTMLElement[] {
	const out: HTMLElement[] = []
	let el: HTMLElement | null = node
	while (el && el !== document.body) {
		for (let s = el.nextElementSibling; s; s = s.nextElementSibling) {
			if (!(s instanceof HTMLElement)) continue
			const position = getComputedStyle(s).position
			if (position === 'absolute' || position === 'fixed') continue
			if (s.offsetParent === null && position !== 'sticky') continue
			out.push(s)
		}
		const parent: HTMLElement | null = el.parentElement
		if (parent) {
			// A desktop shell is the whole app: nothing past it moves (an embedded one sits in a page).
			if (parent.hasAttribute('data-parasol-desktop-shell')) break
			const overflow = getComputedStyle(parent).overflowY
			if (overflow === 'auto' || overflow === 'scroll') break
		}
		el = parent
	}
	return out
}

function clip(axis: 'x' | 'y', hidden: boolean): string {
	if (axis === 'x') return hidden ? 'inset(0 100% 0 0)' : 'inset(0 0 0 0)'
	return hidden ? 'inset(0 0 100% 0)' : 'inset(0 0 0 0)'
}

/** Elements a `transition:reveal` has brought in and not yet taken out. */
const arrived = new WeakSet<HTMLElement>()

export function reveal(
	node: HTMLElement,
	params: RevealParams = {},
	options?: { direction?: Direction },
): { duration: number } {
	// `transition:reveal` is called with 'both' each way, so which way it is going is kept per
	// element: the first call arrives, the next leaves, and so on (an interrupted leave arrives again).
	const direction = options?.direction ?? 'in'
	const leaving = direction === 'out' || (direction === 'both' && arrived.has(node))
	if (direction === 'both') {
		if (leaving) arrived.delete(node)
		else arrived.add(node)
	}
	const duration = params.duration ?? revealMs(node)
	if (duration <= 0 || !motionEnabled() || typeof node.getAnimations !== 'function')
		return { duration: 0 }
	const axis = params.axis ?? 'y'
	const pushed = followers(node)

	if (!leaving) {
		const display = node.style.display
		node.style.display = 'none'
		const before = placesOf(pushed)
		node.style.display = display
		// Slide the followers from their old places (measured without the element) to where they are.
		playFlip(before, { duration, easing: EASE_IN, axis })
		node.animate([{ clipPath: clip(axis, true) }, { clipPath: clip(axis, false) }], {
			duration,
			easing: resolveEasing(node, EASE_IN),
			fill: 'backwards',
		})
		return { duration }
	}

	// Out: where the followers are now, and where they end up without the element.
	const before = placesOf(pushed)
	const display = node.style.display
	node.style.display = 'none'
	const after = placesOf(pushed)
	node.style.display = display
	let moved = 0
	for (const el of pushed) {
		const a = after.get(el)
		const b = before.get(el)
		if (!a || !b) continue
		const d = axis === 'x' ? a.left - b.left : a.top - b.top
		if (Math.abs(d) > 0.5) {
			moved = d
			break
		}
	}
	if (moved) {
		// Keep the element in the layout, but with an end margin that puts the followers where they will
		// end up, so the layout changes once and the followers slide there with transforms.
		const side = axis === 'x' ? 'marginRight' : 'marginBottom'
		const current = parseFloat(getComputedStyle(node)[side]) || 0
		node.style[side] = `${current + moved / layoutScale(node)}px`
	}
	node.style.pointerEvents = 'none'
	playFlip(before, { duration, easing: EASE_OUT, axis })
	node.animate([{ clipPath: clip(axis, false) }, { clipPath: clip(axis, true) }], {
		duration,
		easing: resolveEasing(node, EASE_OUT),
		fill: 'forwards',
	})
	return { duration }
}
