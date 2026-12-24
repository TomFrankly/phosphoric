/**
 * Drag to reorder a vertical list by its rows, the way the Cells list does it: the row lifts and
 * the others make room as it moves, so the list shows where it will land before it's let go. The
 * list renders with the dragged row at the spot `move` reports (the others animated with `flip`
 * the dragged row's own flip is off, as it follows the pointer). A press that doesn't move far
 * enough to be a drag ends with `null`, so it can work as a click. Esc during a drag ends it with
 * `null` too, and the row settles back where it was.
 */
export function dragRow(e: PointerEvent, rows: HTMLElement[], from: number, on: { move: (to: number) => void; end: (to: number | null) => void }) {
	const rects = rows.map((r) => r.getBoundingClientRect())
	const h = rects[from].height
	// Where the dragged row's middle passes each other row: once its leading edge reaches that row's
	// middle, the same distance either way.
	const mids = rects.flatMap((r, k) => (k === from ? [] : [r.top + r.height / 2 + (k > from ? -h / 2 : h / 2)]))
	const start = { x: e.clientX, y: e.clientY }
	const grab = e.clientY - rects[from].top
	let to: number | null = null
	// The dragged row stays under the pointer, within the list, rather than jumping from spot to spot.
	const row = rows[from]
	const top = rects[0].top
	const bottom = rects[rects.length - 1].bottom - h
	let shift = 0
	const follow = (y: number) =>
		// Once the list has re-rendered with the row at its new spot.
		queueMicrotask(() => {
			const at = row.getBoundingClientRect().top - shift
			shift = Math.min(bottom, Math.max(top, y - grab)) - at
			row.style.transform = `translateY(${shift}px)`
		})
	const spotAt = (y: number) => mids.filter((m) => m < y - grab + h / 2).length
	// Each new spot re-renders the list and restarts the other rows' slide, so a very fast sweep
	// changes the spot at most this often, moving the rows in a few steps rather than flickering.
	const SPOT_GAP = 50
	let spotAt0 = 0
	let last: PointerEvent | null = null
	let frame = 0
	let wait: ReturnType<typeof setTimeout> | undefined
	const step = () => {
		frame = 0
		if (!last) return
		const next = spotAt(last.clientY)
		if (next !== to) {
			const left = SPOT_GAP - (performance.now() - spotAt0)
			if (to !== null && left > 0) {
				clearTimeout(wait)
				wait = setTimeout(schedule, left)
			} else {
				spotAt0 = performance.now()
				on.move((to = next))
			}
		}
		follow(last.clientY)
	}
	// One update a frame, however many pointer events come in.
	const schedule = () => (frame ||= requestAnimationFrame(step))
	const move = (ev: PointerEvent) => {
		if (to === null && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 4) return
		last = ev
		schedule()
	}
	const stop = () => {
		window.removeEventListener('pointermove', move)
		window.removeEventListener('pointerup', up)
		window.removeEventListener('pointercancel', up)
		window.removeEventListener('keydown', key, true)
		cancelAnimationFrame(frame)
		clearTimeout(wait)
	}
	// Settles into its spot.
	const settle = () => {
		if (!shift) return
		queueMicrotask(() => {
			row.style.transition = 'transform 120ms ease-out'
			row.style.transform = ''
			setTimeout(() => (row.style.transition = ''), 120)
		})
	}
	const up = () => {
		stop()
		// It lands where the pointer is, whatever was still waiting (a quick flick can end before the first frame).
		if (last) {
			const next = spotAt(last.clientY)
			if (next !== to) on.move((to = next))
		}
		on.end(to)
		settle()
	}
	// Esc puts it back: the list goes back to its order and the row settles where it was.
	const key = (ev: KeyboardEvent) => {
		if (ev.key !== 'Escape' || !last) return
		ev.preventDefault()
		ev.stopImmediatePropagation()
		stop()
		window.addEventListener('pointerup', () => swallowClick(), { once: true })
		on.end(null)
		settle()
	}
	window.addEventListener('pointermove', move)
	window.addEventListener('pointerup', up)
	window.addEventListener('pointercancel', up)
	window.addEventListener('keydown', key, true)
}

/** `list` as it shows while the item at `from` is dragged to spot `to`. */
export function draggedOrder<T>(list: T[], from: number, to: number): T[] {
	const rest = list.filter((_, k) => k !== from)
	return [...rest.slice(0, to), list[from], ...rest.slice(to)]
}

/**
 * `animate:flip` settings for a row of a dragged list. Others slide aside in time with how far they
 * have left to go, so a row whose slide restarts as the drag passes more rows doesn't slow down; the
 * dragged row itself follows the pointer.
 */
export const rowSlide = (lifted: boolean) => ({ duration: lifted ? 0 : (d: number) => Math.min(150, d * 4) })

/**
 * Swallows the click a drag's release makes, so letting go of a dragged row doesn't also open it.
 * Call it when a drag ends.
 */
export function swallowClick() {
	const stop = (e: MouseEvent) => {
		e.stopPropagation()
		e.preventDefault()
	}
	window.addEventListener('click', stop, { capture: true, once: true })
	setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 100)
}
