/**
 * Parasol UI: the Drawer's drag. Pure functions first (drawer.test.ts covers them without a
 * browser), then `drawerDrag`, which moves the card under the pointer.
 *
 * Positions are an `offset`: how far the card's top sits below its top at the expanded snap, in
 * layout px. 0 is expanded, `range` (the expanded height minus the default height) is the default
 * snap, and past `range` the card is being pulled down to close.
 *
 * Every frame moves the card with `translate` and trims its bottom with `clip-path`, never its
 * height (design rule 12). While a drag or a snap runs, the card is laid out once at the expanded
 * height (`data-drawer-hold="tall"`) and clipped at its bottom by the part that would sit below the
 * default card, so it looks the default height until it rises. A snap ends by putting the height
 * the snap wants in place in the same frame the motion stops: nothing jumps.
 */
import { resolveEasing } from '../../motion/flip'
import { motionReduced } from '../../motion/reduced'
import { travelDuration } from '../../motion/travel'

export type DrawerSnap = 'default' | 'expanded'
export type DrawerRelease = DrawerSnap | 'close'

/** Pointer travel (px) before a press on a drag area counts as a drag rather than a tap. */
export const DRAG_SLOP = 4
/** A release faster than this (px per ms) is a fling: it goes one snap in its direction. */
export const FLING_SPEED = 0.5
/** How far past the default snap (px) a slow drag must pull the card to close it, at most. */
export const CLOSE_DISTANCE = 96
/** The farthest the card follows the pointer past its last snap (px). */
export const RUBBER_LIMIT = 32

/** Controls a press on them taps the control instead of starting a drag. */
export const DRAG_SKIP = 'button, a[href], input, textarea, select, label, [role="button"], [contenteditable=""], [contenteditable="true"]'

/**
 * Where a pull past an end lands: the card follows less and less, never more than `limit`.
 * Pulling 0 gives 0; a long pull nears `limit`.
 */
export function rubberBand(pull: number, limit = RUBBER_LIMIT): number {
	if (!(pull > 0) || !(limit > 0)) return 0
	return limit * (1 - 1 / (1 + pull / limit))
}

/**
 * The offset the card is drawn at for a raw offset `raw` (the snap it started at plus the
 * pointer's travel): above the expanded snap (or the default one, when it can't expand) it
 * rubber-bands. Below, it follows the pointer.
 */
export function dragOffset(raw: number, range: number, expandable = true): number {
	const top = expandable ? 0 : range
	return raw < top ? top - rubberBand(top - raw) : raw
}

/** How far the card is clipped at its bottom at `offset`, so it ends where the default card ends. */
export function dragClip(offset: number, range: number): number {
	return Math.min(Math.max(offset, 0), Math.max(range, 0))
}

/**
 * Where a drag lands when the pointer lets go.
 *
 * - `from`: the snap it started at. `offset`: where the card is (see above). `range`: the
 *   distance between the two snaps (0 when it can't expand). `velocity`: px per ms, down is
 *   positive. `closeDistance`: how far past the default snap a slow drag closes it.
 * - A fling goes one snap its way: down from expanded to default, down from default to closed,
 *   up from default to expanded.
 * - A slow drag closes past `closeDistance` below the default snap. Otherwise it expands once it
 *   has risen a quarter of the way from default, and stays expanded until it has dropped a
 *   quarter of the way from expanded (the TJF sheet's thresholds).
 */
export function drawerRelease({
	from,
	offset,
	range,
	velocity = 0,
	closeDistance = CLOSE_DISTANCE,
	expandable = true,
}: {
	from: DrawerSnap
	offset: number
	range: number
	velocity?: number
	closeDistance?: number
	expandable?: boolean
}): DrawerRelease {
	const canExpand = expandable && range > 0
	const rest = canExpand ? range : 0
	const start = from === 'expanded' && canExpand ? 0 : rest
	if (velocity > FLING_SPEED && offset > start) {
		return start === 0 && canExpand ? 'default' : 'close'
	}
	if (velocity < -FLING_SPEED && offset < start && canExpand) return 'expanded'
	if (offset > rest + closeDistance) return 'close'
	if (!canExpand) return 'default'
	const expand = 1 - offset / range
	const stay = from === 'expanded' ? expand > 0.75 : expand > 0.25
	return stay ? 'expanded' : 'default'
}

/** The pointer's speed (px per ms, down positive) over its last moves. */
export function releaseVelocity(samples: { y: number; t: number }[], window = 100): number {
	const last = samples[samples.length - 1]
	if (!last) return 0
	let first = last
	for (let i = samples.length - 2; i >= 0; i--) {
		const s = samples[i]!
		if (last.t - s.t > window) break
		first = s
	}
	const dt = last.t - first.t
	return dt > 0 ? (last.y - first.y) / dt : 0
}

type Options = {
	/** Whether the card can rise to the expanded snap. */
	expandable: () => boolean
	/** The snap it sits at now. */
	snap: () => DrawerSnap
	/** A drag or a snap landed at `snap`: set the state, then `settled` once it's rendered. */
	land: (snap: DrawerSnap) => Promise<void> | void
	/** A drag ended past the close point. False: it stays open, so the card goes back where it was. */
	close: () => boolean | void
	/** The app's animations are off (Disable animations), on top of reduced motion. */
	still?: () => boolean
}

const HOLD = 'data-drawer-hold'

/** Screen px per layout px (the popup card's scale; 1 elsewhere). */
function scaleOf(el: HTMLElement): number {
	return el.offsetHeight ? el.getBoundingClientRect().height / el.offsetHeight || 1 : 1
}

/** The distance between the snaps, in layout px, measured with the height held both ways. */
function measureRange(el: HTMLElement): number {
	const was = el.getAttribute(HOLD)
	el.setAttribute(HOLD, 'short')
	const short = el.offsetHeight
	el.setAttribute(HOLD, 'tall')
	const tall = el.offsetHeight
	if (was === null) el.removeAttribute(HOLD)
	else el.setAttribute(HOLD, was)
	return Math.max(0, tall - short)
}

function overlayOf(el: HTMLElement): HTMLElement | null {
	return el.closest('[data-slot="dialog-card-box"]')?.querySelector<HTMLElement>('[data-slot="dialog-overlay"]') ?? null
}

/**
 * The drag and the snaps of one open Drawer card. Presses start on `[data-drawer-drag]` areas
 * (the handle, the header) but not on the controls in them, which still take taps. Returns
 * `snapTo` for a snap that doesn't come from a drag (`bind:expanded`) and a cleanup.
 */
export function drawerDrag(el: HTMLElement, options: Options) {
	let press: { id: number; y: number; from: DrawerSnap } | null = null
	let drag: {
		id: number
		y: number
		from: DrawerSnap
		range: number
		base: number
		height: number
		offset: number
		scale: number
		samples: { y: number; t: number }[]
	} | null = null
	let motion: Animation[] = []
	let radius = ''
	const overlay = () => overlayOf(el)

	const clipAt = (px: number) => (px > 0 ? `inset(0 0 ${px}px 0 round ${radius})` : 'none')
	const still = () => motionReduced() || !!options.still?.()

	function stop() {
		for (const a of motion) a.cancel()
		motion = []
	}

	function draw(offset: number, range: number) {
		el.style.translate = `0 ${offset}px`
		el.style.clipPath = clipAt(dragClip(offset, range))
	}

	function clear() {
		el.style.translate = ''
		el.style.clipPath = ''
		el.removeAttribute(HOLD)
		const o = overlay()
		if (o) o.style.opacity = ''
	}

	/** Slides from `from` to the snap `to`, then lets the snap's own height take over. */
	async function play(from: number, to: DrawerSnap, range: number) {
		stop()
		const target = to === 'expanded' ? 0 : range
		el.setAttribute(HOLD, 'tall')
		radius = getComputedStyle(el).borderTopLeftRadius || '0px'
		const ms = still() ? 0 : travelDuration(Math.abs(target - from))
		const o = overlay()
		if (ms > 0 && Math.abs(target - from) >= 0.5) {
			const easing = resolveEasing(el, 'var(--parasol-ease-sheet)')
			const card = el.animate(
				[
					{ translate: `0 ${from}px`, clipPath: clipAt(dragClip(from, range)) },
					{ translate: `0 ${target}px`, clipPath: clipAt(dragClip(target, range)) },
				],
				{ duration: ms, easing, fill: 'forwards' },
			)
			// Inline styles from the drag sit under the animation; drop them now it holds the card.
			el.style.translate = ''
			el.style.clipPath = ''
			motion = [card]
			if (o && o.style.opacity) {
				motion.push(o.animate([{ opacity: o.style.opacity }, { opacity: 1 }], { duration: ms, easing, fill: 'forwards' }))
				o.style.opacity = ''
			}
			try {
				await card.finished
			} catch {
				return // cancelled by a new drag
			}
		}
		await options.land(to)
		stop()
		clear()
	}

	function snapTo(to: DrawerSnap) {
		if (drag) return
		const range = measureRange(el)
		if (range < 0.5) return
		void play(to === 'expanded' ? range : 0, to, range)
	}

	function down(e: PointerEvent) {
		if (e.button !== 0 || drag) return
		const target = e.target instanceof Element ? e.target : null
		const area = target?.closest('[data-drawer-drag]')
		if (!area || !el.contains(area)) return
		const control = target?.closest(DRAG_SKIP)
		if (control && el.contains(control) && area.contains(control)) return
		press = { id: e.pointerId, y: e.clientY, from: options.snap() }
		// Until the pointer is captured, it can leave the card (up, over the scrim) on its first move.
		listen(true)
	}

	function listen(on: boolean) {
		const win = el.ownerDocument.defaultView
		if (!win) return
		if (on) {
			win.addEventListener('pointermove', move, true)
			win.addEventListener('pointerup', up, true)
			win.addEventListener('pointercancel', up, true)
		} else {
			win.removeEventListener('pointermove', move, true)
			win.removeEventListener('pointerup', up, true)
			win.removeEventListener('pointercancel', up, true)
		}
	}

	function begin(e: PointerEvent) {
		if (!press) return
		stop()
		const expandable = options.expandable()
		const range = expandable ? measureRange(el) : 0
		const from = range > 0 ? press.from : 'default'
		const scale = scaleOf(el)
		el.setAttribute(HOLD, range > 0 ? 'tall' : 'short')
		radius = getComputedStyle(el).borderTopLeftRadius || '0px'
		drag = {
			id: press.id,
			y: press.y,
			from,
			range,
			base: from === 'expanded' ? 0 : range,
			height: el.offsetHeight - range,
			offset: from === 'expanded' ? 0 : range,
			scale,
			samples: [{ y: e.clientY / scale, t: e.timeStamp }],
		}
		press = null
		try {
			el.setPointerCapture(e.pointerId)
		} catch {
			// a synthetic event: no capture
		}
	}

	function move(e: PointerEvent) {
		if (press && e.pointerId === press.id && Math.abs(e.clientY - press.y) > DRAG_SLOP) begin(e)
		if (!drag || e.pointerId !== drag.id) return
		e.preventDefault()
		const raw = drag.base + (e.clientY - drag.y) / drag.scale
		drag.offset = dragOffset(raw, drag.range, drag.range > 0)
		drag.samples.push({ y: e.clientY / drag.scale, t: e.timeStamp })
		if (drag.samples.length > 8) drag.samples.shift()
		draw(drag.offset, drag.range)
		const o = overlay()
		if (o) {
			const pulled = drag.offset - drag.range
			o.style.opacity = pulled > 0 ? String(Math.max(0, 1 - pulled / Math.max(1, drag.height))) : ''
		}
	}

	function up(e: PointerEvent) {
		if (press && e.pointerId === press.id) {
			press = null
			listen(false)
		}
		if (!drag || e.pointerId !== drag.id) return
		const d = drag
		drag = null
		listen(false)
		try {
			el.releasePointerCapture(e.pointerId)
		} catch {
			// not captured
		}
		if (e.type === 'pointercancel') {
			void play(d.offset, d.from, d.range)
			return
		}
		const result = drawerRelease({
			from: d.from,
			offset: d.offset,
			range: d.range,
			velocity: releaseVelocity(d.samples),
			closeDistance: Math.min(CLOSE_DISTANCE, d.height * 0.3),
			expandable: d.range > 0,
		})
		if (result === 'close') {
			// The card stays where it was let go; the close animation carries it on down from there.
			if (options.close() === false) void play(d.offset, d.from, d.range)
			return
		}
		void play(d.offset, result, d.range)
	}

	el.addEventListener('pointerdown', down)
	return {
		snapTo,
		destroy() {
			el.removeEventListener('pointerdown', down)
			listen(false)
			stop()
		},
	}
}
