import type { Attachment } from 'svelte/attachments'

/**
 * Number drags that feel the same in every control:
 * - Shift lands on round values (1, 2 or 5 times a power of ten, about ten pixels of drag apart).
 * - Cmd (Ctrl on Windows) is for precision: the drag goes at a quarter of the pointer's speed and
 *   lands on finer steps (`fineStep`).
 * Both can be pressed or let go partway through a drag without the value jumping.
 *
 * `scrub()` is the attachment: drag a label or a unit left and right to change a number, as in
 * design apps; double-click it to go back to `reset`. The kit's NumberField, Slider, XYPad and
 * CurveEditor use the helpers below.
 *
 *   <span {@attach scrub({ get: () => v, set: (n) => (v = n), min: 0, max: 10, step: 0.1, reset: 1 })}>Speed</span>
 */

export type DragKeys = Pick<MouseEvent, 'shiftKey' | 'altKey' | 'metaKey' | 'ctrlKey'>

/** How fast a fine drag goes, against the pointer. */
export const FINE = 0.25

export const snaps = (e: DragKeys) => e.shiftKey
export const fine = (e: DragKeys) => e.metaKey || e.ctrlKey

/** The Cmd key as people see it on this system. */
export const modKey = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

/**
 * How far a drag has gone from (x, y), in screen pixels. Movement made while Cmd or Ctrl is held
 * counts for a quarter, so pressing or letting go of it never makes the value jump.
 */
export function dragTravel(x: number, y: number) {
	let last = { x, y }
	const total = { dx: 0, dy: 0 }
	return (e: DragKeys & Pick<MouseEvent, 'clientX' | 'clientY'>) => {
		const f = fine(e) ? FINE : 1
		total.dx += (e.clientX - last.x) * f
		total.dy += (e.clientY - last.y) * f
		last = { x: e.clientX, y: e.clientY }
		return { ...total }
	}
}

/** The step a value lands on while Cmd or Ctrl is held: 1 for coarser steps, so a drag never lands between whole numbers. */
export const fineStep = (step: number) => (step > 1 ? 1 : step)

/** `v` on a multiple of `step`, without float noise such as 0.5700000000000001. */
export const onStep = (v: number, step: number) => (step > 0 ? Number((Math.round(v / step) * step).toFixed(10)) : v)

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** A round step (1, 2 or 5 times a power of ten) of at least a twentieth of `range`. */
export function roundStep(range: number) {
	const rough = Math.abs(range) / 20
	if (!rough) return 1
	const p = 10 ** Math.floor(Math.log10(rough))
	return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= rough) ?? 10 * p
}

/**
 * The step a dragged value lands on: round values with Shift, `fineBy` with Cmd or Ctrl, else
 * `step`. `perPx` is how much one pixel of drag moves the value just now.
 */
export const dragStep = (e: DragKeys, step: number, perPx: number, fineBy = fineStep(step)) =>
	snaps(e) ? Math.max(step, roundStep(perPx * 200)) : fine(e) ? fineBy : step

/**
 * A scale from a value to a share of its range (0 to 1) and back: even, or log (each share of the
 * range multiplies the value by the same factor, for ranges such as 0.01 to 10; needs `min` above 0).
 */
export type Scale = { toShare: (v: number) => number; fromShare: (s: number) => number }

export function scaleOf(min: number, max: number, log = false): Scale {
	if (log && min > 0 && max > min) {
		const span = Math.log(max / min)
		return {
			toShare: (v) => clamp(Math.log(Math.max(v, min) / min) / span, 0, 1),
			fromShare: (s) => min * Math.exp(clamp(s, 0, 1) * span),
		}
	}
	const span = max - min || 1
	return { toShare: (v) => clamp((v - min) / span, 0, 1), fromShare: (s) => min + clamp(s, 0, 1) * span }
}

/**
 * A log-scale value rounded to `step` and to three significant figures, so 0.0123 stays 0.0123
 * but 1234.5 becomes 1230: the low end keeps its detail, the high end lands on round numbers.
 */
export function logRound(v: number, step: number) {
	if (v <= 0) return onStep(v, step)
	return onStep(v, Math.max(step, 10 ** (Math.floor(Math.log10(v)) - 2)))
}

/** How many pixels of drag cross a whole log-scale range, end to end. */
export const LOG_SPAN_PX = 300

/**
 * A log-scale drag: where `start` lands after `dx` pixels, when every pixel multiplies the value by
 * the same factor and the whole range from `min` to `max` (min above 0) takes `LOG_SPAN_PX`. Also
 * how much one pixel moves it there, for picking round steps. Not rounded or clamped.
 */
export function logDrag(start: number, dx: number, min: number, max: number) {
	const k = Math.log(max / min) / LOG_SPAN_PX
	const at = Math.max(start, min) * Math.exp(dx * k)
	return { at, perPx: at * k }
}

export type ScrubOptions = {
	get: () => number
	set: (v: number) => void
	min?: number
	max?: number
	step?: number
	/** The step while Cmd or Ctrl is held (`fineStep(step)` when not given). */
	fine?: number
	/** How much one pixel of drag moves the value (default: the range over 300 pixels, at least `step`). */
	perPx?: number
	/** Log scale: each pixel multiplies the value instead of adding `perPx` (needs `min` above 0 and a `max`). */
	log?: boolean
	/** The value a double-click sets. */
	reset?: number
	disabled?: boolean
}

/** Drag the element left or right to change a number; see the module comment. */
export function scrub(opts: ScrubOptions): Attachment<HTMLElement> {
	return (node) => {
		let drag: { id: number; x: number; start: number; moved: boolean; travel: ReturnType<typeof dragTravel> } | null = null
		/** A drag ends in a click, which would focus a label's field. */
		let swallowClick = false

		node.style.cursor = opts.disabled ? '' : 'ew-resize'
		node.style.touchAction = opts.disabled ? '' : 'none'

		function down(e: PointerEvent) {
			if (opts.disabled || e.button !== 0) return
			e.preventDefault()
			drag = { id: e.pointerId, x: e.clientX, start: opts.get(), moved: false, travel: dragTravel(e.clientX, e.clientY) }
			node.setPointerCapture?.(e.pointerId)
		}
		function move(e: PointerEvent) {
			if (!drag || e.pointerId !== drag.id) return
			const { dx } = drag.travel(e)
			if (!drag.moved && Math.abs(e.clientX - drag.x) < 2) return
			if (!drag.moved) document.body.style.cursor = 'ew-resize'
			drag.moved = true
			const step = opts.step ?? 1
			const { min = -Infinity, max = Infinity } = opts
			const even = opts.perPx ?? (Number.isFinite(max - min) ? Math.max(step, (max - min) / 300) : step)
			const log = opts.log && min > 0 && Number.isFinite(max) ? logDrag(drag.start, dx, min, max) : null
			const raw = log ? log.at : drag.start + dx * even
			const by = dragStep(e, step, log ? log.perPx : even, opts.fine)
			opts.set(clamp(log && !snaps(e) && !fine(e) ? logRound(raw, step) : onStep(raw, by), min, max))
		}
		function up(e: PointerEvent) {
			if (!drag || e.pointerId !== drag.id) return
			if (drag.moved) document.body.style.cursor = ''
			swallowClick = drag.moved
			drag = null
			if (node.hasPointerCapture?.(e.pointerId)) node.releasePointerCapture(e.pointerId)
		}
		function click(e: MouseEvent) {
			if (!swallowClick) return
			swallowClick = false
			e.preventDefault()
			e.stopPropagation()
		}
		function dblclick(e: MouseEvent) {
			if (opts.disabled || opts.reset === undefined) return
			e.preventDefault()
			window.getSelection()?.removeAllRanges()
			if (opts.get() !== opts.reset) opts.set(opts.reset)
		}

		node.addEventListener('pointerdown', down)
		node.addEventListener('dblclick', dblclick)
		node.addEventListener('click', click, true)
		node.addEventListener('pointermove', move)
		node.addEventListener('pointerup', up)
		node.addEventListener('pointercancel', up)
		return () => {
			node.removeEventListener('pointerdown', down)
			node.removeEventListener('dblclick', dblclick)
			node.removeEventListener('click', click, true)
			node.removeEventListener('pointermove', move)
			node.removeEventListener('pointerup', up)
			node.removeEventListener('pointercancel', up)
			node.style.cursor = ''
			node.style.touchAction = ''
		}
	}
}

/** One axis of a point: its range and the step it lands on. */
export type PointAxis = { min: number; max: number; step?: number }

/**
 * Drags a point in two numbers from a pointerdown (the XY pad's dot, a curve's handle): each pixel
 * moves x by `perPx[0]` and y by `perPx[1]` (negative when y grows upward), from where the point
 * was at the press. The drag keys work on both axes; each lands on its own step and stays in its
 * range. The listeners go when the pointer is let go.
 */
export function dragPoint(
	e: PointerEvent,
	o: { start: [number, number]; perPx: [number, number]; x: PointAxis; y: PointAxis; set: (x: number, y: number) => void },
) {
	const travel = dragTravel(e.clientX, e.clientY)
	const land = (raw: number, a: PointAxis, perPx: number, ev: PointerEvent) => clamp(onStep(raw, dragStep(ev, a.step ?? 0, Math.abs(perPx))), a.min, a.max)
	const move = (ev: PointerEvent) => {
		if (ev.pointerId !== e.pointerId) return
		const { dx, dy } = travel(ev)
		o.set(land(o.start[0] + dx * o.perPx[0], o.x, o.perPx[0], ev), land(o.start[1] + dy * o.perPx[1], o.y, o.perPx[1], ev))
	}
	const end = (ev: PointerEvent) => {
		if (ev.pointerId !== e.pointerId) return
		window.removeEventListener('pointermove', move)
		window.removeEventListener('pointerup', end)
		window.removeEventListener('pointercancel', end)
	}
	window.addEventListener('pointermove', move)
	window.addEventListener('pointerup', end)
	window.addEventListener('pointercancel', end)
}
