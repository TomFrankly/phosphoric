/**
 * How long a move takes when its travel distance varies with the layout (design rule 61): a
 * drawer, a long scroll glide. Small fixed-size things keep their ladder step
 * (`motion.duration`) and don't need this.
 *
 * - `fast + distance * TRAVEL_MS_PER_PX`, clamped to the ladder steps `min` (default `slow`) and
 *   `max` (default `page`), so a short hop never drops below `slow` and a long one never drags.
 * - A sheet that covers the card doesn't use this: it rises 40% of its height at `page` (`./rise`).
 * - Exits (`out: true`) run at `EXIT_FACTOR` of that, rounded: leaving is quicker than arriving.
 * - Reduced motion returns the reduced-motion value of `max`, which is 0. `reduced` defaults to
 *   `motionReduced()` (the OS setting or the app's `setMotion('reduced')`, ./reduced).
 * - `distance` is layout px. Inside the popup card (CLAUDE.md, popup scale) a screen distance has
 *   to go through the host's layout length first. NaN and negative distances count as 0.
 * - Durations come from the motion tokens, never from numbers written here.
 */
import { motion, reducedMotion } from '@parasolui/tokens/native'
import { motionReduced } from './reduced'

export type Step = keyof typeof motion.duration

/** Extra ms per layout px of travel. */
export const TRAVEL_MS_PER_PX = 0.3
/** An exit runs at this share of the entrance. */
export const EXIT_FACTOR = 0.7

export function travelDuration(
	distance: number,
	options: { out?: boolean; min?: Step; max?: Step; reduced?: boolean; msPerPx?: number } = {},
): number {
	const { out = false, min = 'slow', max = 'page', reduced = motionReduced(), msPerPx = TRAVEL_MS_PER_PX } = options
	if (reduced) return reducedMotion.duration[max]
	const d = motion.duration
	const px = Number.isFinite(distance) && distance > 0 ? distance : 0
	const ms = Math.min(d[max], Math.max(d[min], d.fast + px * msPerPx))
	return out ? Math.round(ms * EXIT_FACTOR) : ms
}

/**
 * A CSS `cubic-bezier(x1, y1, x2, y2)` as an easing function `t => eased t`, for Svelte
 * transitions (which want a function, not a string). Feed it `motion.easing.*` so the curve stays
 * the token's.
 */
export function bezier([x1, y1, x2, y2]: readonly [number, number, number, number]): (t: number) => number {
	const cx = 3 * x1
	const bx = 3 * (x2 - x1) - cx
	const ax = 1 - cx - bx
	const cy = 3 * y1
	const by = 3 * (y2 - y1) - cy
	const ay = 1 - cy - by
	const x = (s: number) => ((ax * s + bx) * s + cx) * s
	const y = (s: number) => ((ay * s + by) * s + cy) * s
	return (t) => {
		if (t <= 0) return 0
		if (t >= 1) return 1
		let lo = 0
		let hi = 1
		let s = t
		for (let i = 0; i < 24; i++) {
			const d = x(s) - t
			if (Math.abs(d) < 1e-6) break
			if (d > 0) hi = s
			else lo = s
			s = (lo + hi) / 2
		}
		return y(s)
	}
}

