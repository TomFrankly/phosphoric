/**
 * Where each toast in a stack sits. Pure, in layout pixels (offsetHeight), so the popup's scale
 * transform never enters it (CLAUDE.md, popup scale).
 *
 * Index 0 is the newest toast, at the edge (bottom or top). Collapsed, the ones behind peek out
 * by `peek` px each and shrink a little, cut to the front toast's height: a deck. Expanded (hover,
 * focus, or reduced motion), they lay out at full height with a gap: a column.
 */

export type StackOptions = {
	expanded: boolean
	/** How many toasts show; the rest wait (opacity 0) until the front ones go. */
	visible?: number
	gap?: number
	peek?: number
	/** How much each toast behind the front one shrinks. */
	shrink?: number
}

export type StackSlot = {
	/** Distance from the edge, in layout px (towards the middle of the card). */
	offset: number
	scale: number
	opacity: number
	/** Collapsed and behind: drawn at the front toast's height with its content faded out. */
	behind: boolean
	/** Height to draw at, or null for the toast's own height. */
	height: number | null
	z: number
	hidden: boolean
}

export const STACK_DEFAULTS = { visible: 3, gap: 8, peek: 10, shrink: 0.05 }

export function stackLayout(heights: number[], options: StackOptions): StackSlot[] {
	const { expanded, visible, gap, peek, shrink } = { ...STACK_DEFAULTS, ...options }
	const front = heights[0] ?? 0
	let before = 0
	return heights.map((h, i) => {
		const hidden = i >= visible
		const slot: StackSlot =
			expanded ?
				{ offset: before + gap * i, scale: 1, opacity: hidden ? 0 : 1, behind: false, height: null, z: 100 - i, hidden }
			:	{
					offset: peek * Math.min(i, visible - 1),
					scale: 1 - shrink * Math.min(i, visible - 1),
					opacity: hidden ? 0 : 1,
					behind: i > 0,
					height: i > 0 ? front : null,
					z: 100 - i,
					hidden,
				}
		before += h
		return slot
	})
}

/** The stack's own height: the hover and focus target, gaps included, so the deck doesn't
 * collapse while the pointer crosses a gap. */
export function stackHeight(heights: number[], options: StackOptions): number {
	const { expanded, visible, gap, peek } = { ...STACK_DEFAULTS, ...options }
	const shown = heights.slice(0, visible)
	if (!shown.length) return 0
	if (expanded) return shown.reduce((a, b) => a + b, 0) + gap * (shown.length - 1)
	return shown[0] + peek * (shown.length - 1)
}

/** Swipe to dismiss: past `distance` layout px, or a flick faster than `velocity` px/ms. */
export function swipeDismisses(dx: number, ms: number, distance = 45, velocity = 0.11) {
	return Math.abs(dx) >= distance || (ms > 0 && Math.abs(dx) / ms >= velocity && Math.abs(dx) > 8)
}
