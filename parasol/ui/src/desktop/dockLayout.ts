/**
 * How the DockPanes in one row share it. Pure, so it's unit tested (dockLayout.test.ts).
 *
 * The main area keeps the largest `room` of the open panes. The pane acted on last (opened,
 * dragged, keyed) keeps the width it asks for; the others give way, the least recent first, down
 * to their `min`. Still too wide: the most recent `float` pane lies over the main area instead,
 * and the rest share again without it. Still too wide: the panes stay at their minimums and the
 * last one acted on is told it doesn't fit (a pane being opened then refuses).
 *
 * A shut pane gets the width it would have if it were opened now, so it opens at that width.
 */
import { clampSize } from './splitPane'

export type DockWant = {
	key: number
	open: boolean
	/** The width it asks for (its saved size). */
	want: number
	min: number
	max: number
	/** Width the main area keeps. */
	room: number
	float: boolean
	/** When it was last acted on: higher is more recent. */
	stamp: number
}

export type DockPlace = { width: number; floating: boolean; fits: boolean }

/** How much of the main area a floating pane leaves uncovered. */
export const FLOAT_GAP = 48

export function layoutDocks(row: number, docks: DockWant[]): Map<number, DockPlace> {
	const out = place(row, docks.filter((d) => d.open))
	for (const d of docks) {
		if (d.open) continue
		// As if opened now: the newest open pane.
		const opened = { ...d, open: true, stamp: Infinity }
		const p = place(row, [...docks.filter((o) => o.open), opened]).get(d.key)
		if (p) out.set(d.key, p)
	}
	return out
}

function place(row: number, open: DockWant[]): Map<number, DockPlace> {
	const out = new Map<number, DockPlace>()
	const oldest = [...open].sort((a, b) => a.stamp - b.stamp)
	const newest = oldest[oldest.length - 1]
	const widthOf = (d: DockWant) => Math.max(d.min, Math.min(d.max, d.want))
	if (row <= 0) {
		for (const d of open) out.set(d.key, { width: widthOf(d), floating: false, fits: true })
		return out
	}
	const keep = Math.max(0, ...open.map((d) => d.room))
	let docked = oldest
	for (;;) {
		const widths = new Map(docked.map((d) => [d.key, widthOf(d)]))
		let over = [...widths.values()].reduce((a, b) => a + b, 0) - (row - keep)
		// The least recent give way first, down to their minimum; the newest last.
		for (const d of docked) {
			if (over <= 0) break
			const w = widths.get(d.key)!
			const give = Math.min(over, w - d.min)
			widths.set(d.key, w - give)
			over -= give
		}
		const floater = over > 0 ? [...docked].reverse().find((d) => d.float) : undefined
		if (floater) {
			// It lies over the main area at its own width, leaving a strip uncovered.
			const width = clampSize(floater.want, { min: Math.max(0, Math.min(floater.min, row - FLOAT_GAP)), max: floater.max, total: row, endMin: FLOAT_GAP })
			out.set(floater.key, { width, floating: true, fits: true })
			docked = docked.filter((d) => d !== floater)
			continue
		}
		for (const d of docked) out.set(d.key, { width: Math.round(widths.get(d.key)!), floating: false, fits: over <= 0 || d !== newest })
		return out
	}
}

/** The limits a pane's own drag or keys move within: the others may give way to their minimum. */
export function dragLimits(row: number, me: DockWant, docks: DockWant[], layout: Map<number, DockPlace>) {
	if (layout.get(me.key)?.floating) return { min: Math.max(0, Math.min(me.min, row - FLOAT_GAP)), max: me.max, total: row, endMin: FLOAT_GAP }
	const open = docks.filter((d) => d.open && d.key !== me.key && !layout.get(d.key)?.floating)
	const others = open.reduce((sum, d) => sum + d.min, 0)
	const keep = Math.max(me.room, ...open.map((d) => d.room))
	return { min: me.min, max: me.max, total: row > 0 ? Math.max(1, row - others) : 0, endMin: keep }
}
