/**
 * The kit's one motion switch (design rule 74). An app's Disable animations setting calls
 * `setMotion('reduced')`, which puts `data-parasol-motion="reduced"` on the root element. From then on:
 *  - every `--parasol-duration-*` token and spring duration is 0ms (tokens.css zeroes them under the
 *    attribute as it does under the OS's `prefers-reduced-motion: reduce`), so CSS timed with a
 *    token stops;
 *  - tact.css and effects.css stop their moving parts (they read the same attribute);
 *  - the script helpers (`reveal`, `disclose`, the FLIP helpers, `leaveMenu`, `swapLayout`,
 *    `travelDuration`, `riseDuration`) ask `motionReduced()`, which is true for the attribute or
 *    the OS setting.
 * `setMotion('full')` takes the attribute off; the OS setting still applies.
 */

export const MOTION_ATTR = 'data-parasol-motion'

export type MotionMode = 'full' | 'reduced'

/** Turns the app's own reduced motion on or off for `doc` (its root element carries the attribute). */
export function setMotion(mode: MotionMode, doc: Document | undefined = typeof document === 'undefined' ? undefined : document): void {
	const root = doc?.documentElement
	if (!root) return
	if (mode === 'reduced') root.setAttribute(MOTION_ATTR, 'reduced')
	else root.removeAttribute(MOTION_ATTR)
}

/** The app turned motion off with `setMotion('reduced')`. */
export function appMotionReduced(doc: Document | undefined = typeof document === 'undefined' ? undefined : document): boolean {
	return doc?.documentElement?.getAttribute(MOTION_ATTR) === 'reduced'
}

/** The OS asks for reduced motion. False where there is no matchMedia (jsdom). */
export function osMotionReduced(view: Window | null | undefined = typeof window === 'undefined' ? undefined : window): boolean {
	try {
		return !!view?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
	} catch {
		return false
	}
}

/** Motion is off: the app's switch or the OS setting. `doc` defaults to the page's document. */
export function motionReduced(doc: Document | undefined = typeof document === 'undefined' ? undefined : document): boolean {
	return appMotionReduced(doc) || osMotionReduced(doc?.defaultView ?? (typeof window === 'undefined' ? undefined : window))
}
