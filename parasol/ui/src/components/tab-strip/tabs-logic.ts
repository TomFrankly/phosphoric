/**
 * The tab rows' pure logic, kept out of the components so it is unit-tested on its own:
 * which tabs fit before "N more", where the keys move to, where a moved tab lands, and which tab
 * opens after a close.
 */

/**
 * Which tabs show when the row has `room` px and the rest fold into "N more" (rule 105):
 * the tabs in order while they fit, and the open tab always, in the last place if it wouldn't
 * have fitted. `more` is the "N more" button's width (with its gap), counted only when something
 * folds. Returns the shown indices, in order.
 */
export function fitTabs(widths: readonly number[], active: number, room: number, more: number, gap = 0): number[] {
	const all = widths.map((_, i) => i)
	const total = widths.reduce((sum, w) => sum + w, 0) + gap * Math.max(0, widths.length - 1)
	if (total <= room + 0.5) return all
	const budget = room - more
	const own = active >= 0 ? widths[active] : 0
	let used = own
	const shown: number[] = []
	for (const i of all) {
		if (i === active) continue
		const next = used + gap + widths[i]
		if (next > budget + 0.5) break
		used = next
		shown.push(i)
	}
	// The open tab keeps its own place among the shown ones, or comes last when it is past them.
	if (active >= 0) shown.push(active)
	return shown.sort((a, b) => a - b)
}

/** Where ← → Home End go from `from` among the tabs that can take focus (wrapping), or -1 for another key. */
export function stepTab(enabled: readonly boolean[], from: number, key: string): number {
	const live = enabled.flatMap((ok, i) => (ok ? [i] : []))
	if (!live.length) return -1
	if (key === 'Home') return live[0]
	if (key === 'End') return live[live.length - 1]
	const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0
	if (!step) return -1
	const at = live.indexOf(from)
	if (at === -1) return live[0]
	return live[(at + step + live.length) % live.length]
}

/** The index range a tab may move within: pinned tabs stay among the pinned, the rest after them. */
export function moveBounds(pinned: readonly boolean[], index: number): [number, number] {
	const pins = pinned.filter(Boolean).length
	return pinned[index] ? [0, pins - 1] : [pins, pinned.length - 1]
}

/** `index` moved by `by` places, kept inside its group (moveBounds). */
export function moveBy(pinned: readonly boolean[], index: number, by: number): number {
	const [lo, hi] = moveBounds(pinned, index)
	return Math.max(lo, Math.min(hi, index + by))
}

/** `list` with the item at `from` moved to `to`. */
export function reorder<T>(list: readonly T[], from: number, to: number): T[] {
	const next = list.slice()
	const [item] = next.splice(from, 1)
	next.splice(to, 0, item)
	return next
}

/**
 * The tab to open once `closing` close: the open tab stays if it isn't closing; else its nearest
 * neighbour to the right that stays, else to the left. Undefined when nothing is left.
 */
export function afterClose<Id>(ids: readonly Id[], closing: readonly Id[], open: Id): Id | undefined {
	const gone = new Set(closing)
	if (!gone.has(open)) return open
	const at = ids.indexOf(open)
	for (let i = at + 1; i < ids.length; i++) if (!gone.has(ids[i])) return ids[i]
	for (let i = at - 1; i >= 0; i--) if (!gone.has(ids[i])) return ids[i]
	return undefined
}

/**
 * Where a dragged tab lands: its centre `dx` px from where it started, compared with the other
 * tabs' centres (`centres`, measured before the drag), kept inside its group.
 */
export function dropIndex(centres: readonly number[], from: number, dx: number, bounds: [number, number]): number {
	const mid = centres[from] + dx
	let to = from
	if (dx > 0) for (let i = from + 1; i <= bounds[1] && centres[i] <= mid; i++) to = i
	else for (let i = from - 1; i >= bounds[0] && centres[i] >= mid; i--) to = i
	return to
}
