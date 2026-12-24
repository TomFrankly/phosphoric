/**
 * SplitPane's sizing rules (SplitPane.svelte), kept apart so they can be tested without a DOM.
 * Sizes are the start pane's width in px. The Link Checker's resizer is the model: arrows step
 * 16px, Shift + arrow 48px, Home / End go to the limits, a double-click resets.
 */

export const SPLIT_STEP = 16
export const SPLIT_STEP_BIG = 48

export type SplitLimits = {
	/** The start pane's smallest width. */
	min: number
	/** Its largest width, before the end pane's own minimum is taken off. */
	max: number
	/** The whole split's width; 0 while it hasn't been measured. */
	total: number
	/** Room the end pane always keeps. */
	endMin: number
}

/** The largest width the start pane can have: `max`, and never past the end pane's minimum. */
export function maxSize({ min, max, total, endMin }: SplitLimits): number {
	const room = total > 0 ? total - endMin : max
	return Math.max(min, Math.min(max, room))
}

export function clampSize(size: number, limits: SplitLimits): number {
	return Math.round(Math.min(maxSize(limits), Math.max(limits.min, size)))
}

/** The size a key on the divider asks for, or null when the key isn't one of the divider's. */
export function keySize(key: string, shift: boolean, size: number, limits: SplitLimits): number | null {
	const step = shift ? SPLIT_STEP_BIG : SPLIT_STEP
	switch (key) {
		case 'ArrowLeft':
			return clampSize(size - step, limits)
		case 'ArrowRight':
			return clampSize(size + step, limits)
		case 'Home':
			return limits.min
		case 'End':
			return maxSize(limits)
		default:
			return null
	}
}

/** The key as the size sees it: for an end pane (`sized="end"`), ← widens it, so the arrows swap. */
export function sizedKey(key: string, sized: 'start' | 'end'): string {
	if (sized === 'start') return key
	return key === 'ArrowLeft' ? 'ArrowRight' : key === 'ArrowRight' ? 'ArrowLeft' : key
}

/** How close (px) a drag has to come to a snap width to land on it. */
export const SNAP_DISTANCE = 12

/** The snap width nearest `size` within `distance`, or `size` itself when none is that close. */
export function snapSize(size: number, snaps: readonly number[], distance = SNAP_DISTANCE): number {
	let best = size
	let gap = distance
	for (const s of snaps) {
		const d = Math.abs(s - size)
		if (d <= gap) {
			best = s
			gap = d
		}
	}
	return best
}

/**
 * Where a drag puts a pane, shared by SplitPane and DockPane. `raw` is the width the pointer asks
 * for. Dragged past half its `min` (with `collapsible`) the pane shuts; otherwise the width lands on
 * a snap width that's near (macOS's split views snap the same way), then stays within the limits.
 */
export function dragSize(raw: number, limits: SplitLimits, options: { snaps?: readonly number[]; collapsible?: boolean } = {}): { size: number; shut: boolean } {
	if (options.collapsible && raw < limits.min / 2) return { size: limits.min, shut: true }
	return { size: clampSize(snapSize(raw, options.snaps ?? []), limits), shut: false }
}
