/**
 * The sheet rise (design rule 61): a sheet that covers the card comes up 40% of its own height
 * while it fades in, over the `page` step on the `sheet` ease. The Scratchpad (CSS `pad-up`) and
 * the Settings sheet (`sheetRise`) share these numbers, so they move the same.
 *
 * - Arrive: `translateY(40% -> 0)` and `opacity 0 -> 1`, `page`, `sheet` ease.
 * - Leave: the same moves backwards at `EXIT_FACTOR` of the duration, on the `exit` ease.
 * - Reduced motion (the OS setting, the app's `setMotion('reduced')`, or `disabled`) is 0.
 * - A short rise instead of the full height: a full-height slide on a front-loaded curve jumps
 *   hundreds of px in the first frames, which reads as fast and overshooting.
 */
import { motion, reducedMotion } from '@parasolui/tokens/native'
import { motionReduced } from './reduced'
import { EXIT_FACTOR, bezier } from './travel'

/** How far below its place the sheet starts, as a share of its own height. */
export const RISE_FROM = 0.4
/** The ladder step the rise runs on. */
export const RISE_STEP = 'page' as const

const arrive = bezier(motion.easing.sheet)
const leave = bezier(motion.easing.exit)

/** How long a rise takes in ms (0 under reduced motion). */
export function riseDuration({ out = false, reduced = motionReduced() }: { out?: boolean; reduced?: boolean } = {}): number {
	if (reduced) return reducedMotion.duration[RISE_STEP]
	const ms = motion.duration[RISE_STEP]
	return out ? Math.round(ms * EXIT_FACTOR) : ms
}

/**
 * Svelte transition for a sheet: `in:sheetRise={{ disabled }} out:sheetRise={{ out: true, disabled }}`.
 * `disabled` is true when animations are off (the host's medium duration is 0).
 */
export function sheetRise(
	_node: Element,
	{ out = false, disabled = false }: { out?: boolean; disabled?: boolean } = {},
) {
	return {
		duration: riseDuration({ out, reduced: disabled || motionReduced() }),
		easing: out ? leave : arrive,
		css: (t: number) => `transform: translateY(${(1 - t) * RISE_FROM * 100}%); opacity: ${t}`,
	}
}
