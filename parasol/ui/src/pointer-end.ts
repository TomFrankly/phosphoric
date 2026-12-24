/**
 * Ends a drag or press however it ends. A pointerup listener alone misses some: a press
 * released outside the window or frame, or lost to the browser (a pointercancel, the window
 * losing focus), would otherwise carry on when the pointer comes back. Used by the annotator's
 * drags and the reading panels' selection bars. Unit tested in pointer-end.test.ts.
 */

/** A pointermove with no button held: the release happened where we couldn't hear it. */
export function isReleased(e: { buttons?: number }): boolean {
	return e.buttons === 0
}

/**
 * Calls `onEnd` once, on the first of: pointerup, pointercancel or lostpointercapture anywhere
 * in `target`'s window, a pointermove with no button held, or the window losing focus. Returns
 * a stop function (also run by the end itself).
 */
export function watchPointerEnd(
	target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
	onEnd: () => void,
): () => void {
	let done = false
	const end = () => {
		if (done) return
		stop()
		onEnd()
	}
	const move = (e: Event) => {
		if (isReleased(e as PointerEvent)) end()
	}
	// The window's own blur only: a control losing focus also sends a blur through the window.
	const blur = (e: Event) => {
		if (e.target === target) end()
	}
	const types = ['pointerup', 'pointercancel', 'lostpointercapture'] as const
	function stop() {
		if (done) return
		done = true
		for (const type of types) target.removeEventListener(type, end, true)
		target.removeEventListener('pointermove', move, true)
		target.removeEventListener('blur', blur)
	}
	for (const type of types) target.addEventListener(type, end, true)
	target.addEventListener('pointermove', move, true)
	target.addEventListener('blur', blur)
	return stop
}
