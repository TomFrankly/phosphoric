/**
 * Items of a list, grid or board that rearrange (sort, filter, group) move as one motion instead
 * of jumping (flourish 8), and the items of a layout's first render come in as a short cascade
 * (flourish 6). Both find their items by a key attribute, not by element, so an item the layout
 * drew again elsewhere (into another group, another line of cards) still slides from its old place.
 *
 * - `snapshotItems(root)` before the change: where every keyed item is on screen, and the item
 *   itself (kept for an item that leaves). Keys are `data-row-id` (with `data-group`, so a row in
 *   two groups is two items) and `data-flip-key` (a group header, a board column).
 * - `playReorder(root, snap)` once the DOM shows the change:
 *   - an item that was on screen and still is slides from its old place (`translate`, so its own
 *     transform stays); one nested in a moving item (a card in a moving column) moves by the
 *     difference only, so it doesn't travel twice;
 *   - an item that came from off screen (a long list's window drew it fresh), or that wasn't
 *     there before (a filter let it back in), fades in where it is, instead of flying across;
 *   - an item that left fades out where it was: a copy of it (inert, hidden from screen readers,
 *     no keys or ids) laid over its old place in the nearest of its old ancestors that stayed
 *     (so a board column or a table's scroller still clips it), then removed. Transform and opacity only
 *     (design rule 12).
 *   - The move takes `travelDuration` of the longest slide (design rule 61), on the `in` curve;
 *     the fade out is the exit at `EXIT_FACTOR` of that.
 * - `staggerIn(root)` on a layout's first render: the items on screen fade and rise a few px in
 *   turn, at most `STAGGER_CAP_MS` from the first to the last, so a long list takes no longer
 *   than a short one.
 * - Reduced motion (the OS setting or `setMotion('reduced')`) and no Web Animations (jsdom):
 *   nothing moves; the layout just shows its new state.
 * - Rects are screen px, `translate` layout px (`layoutScale`, the popup card's scale).
 */
import { motion } from '@parasolui/tokens/native'
import { layoutScale, motionEnabled, resolveEasing, EASE_IN } from './flip'
import { EXIT_FACTOR, travelDuration } from './travel'

/** The items a reorder moves: rows and cards (by row and group) and headers or columns (`data-flip-key`). */
export const ITEM_SELECTOR = '[data-row-id], [data-flip-key]'

/** The longest a first-render cascade runs from its first item to its last, ms (flourish 6: about 150). */
export const STAGGER_CAP_MS = 150
/** The most time between two items of a cascade, ms. */
export const STAGGER_STEP_MS = 30
/** How far an item of a cascade rises as it fades in, layout px. */
export const STAGGER_RISE_PX = 6

type Item = { el: HTMLElement; left: number; top: number; width: number; height: number; seen: boolean; homes: HTMLElement[] }
export type ItemSnapshot = { items: Map<string, Item> }

/** An item's key: its `data-flip-key`, or its row with the group it sits in. */
export function reorderKey(el: HTMLElement): string | null {
	const flip = el.dataset.flipKey
	if (flip != null) return `k\u0000${flip}`
	const row = el.dataset.rowId
	if (row == null) return null
	return `r\u0000${el.dataset.group ?? ''}\u0000${row}`
}

/** The keyed items in `root`, outermost first (a column before its cards). */
function itemsIn(root: HTMLElement): HTMLElement[] {
	return [...root.querySelectorAll<HTMLElement>(ITEM_SELECTOR)].filter((el) => !el.hasAttribute('data-parasol-leaving'))
}

/** The part of the screen `root` shows its items in. */
function viewOf(root: HTMLElement): DOMRect {
	return root.getBoundingClientRect()
}

const meets = (r: { left: number; top: number; width: number; height: number }, v: DOMRect) =>
	r.top < v.bottom && r.top + r.height > v.top && r.left < v.right && r.left + r.width > v.left

/** Where every keyed item in `root` is now. Take it just before the change. */
export function snapshotItems(root: HTMLElement): ItemSnapshot {
	const view = viewOf(root)
	const items = new Map<string, Item>()
	for (const el of itemsIn(root)) {
		const key = reorderKey(el)
		if (key == null || items.has(key)) continue
		const r = el.getBoundingClientRect()
		// Its ancestors up to the root: a copy of it, if it leaves, goes in the nearest that stays.
		const homes: HTMLElement[] = []
		for (let up = el.parentElement; up && up !== root; up = up.parentElement) homes.push(up)
		homes.push(root)
		const it = { el, left: r.left, top: r.top, width: r.width, height: r.height, seen: false, homes }
		it.seen = meets(it, view)
		items.set(key, it)
	}
	return { items }
}

/** Running motion per root, so a second change takes over from the first (it measures mid-way). */
const running = new WeakMap<HTMLElement, Animation[]>()

/** Stops a root's reorder motion where it is (its next snapshot measures from there). */
export function stopReorder(root: HTMLElement): void {
	for (const a of running.get(root) ?? []) a.cancel()
	running.delete(root)
	for (const g of root.querySelectorAll('[data-parasol-leaving]')) g.remove()
}

/**
 * Plays the change `snap` was taken before: slides what moved, fades in what came from off
 * screen, fades out what left. Returns the animations.
 */
export function playReorder(root: HTMLElement, snap: ItemSnapshot, { reduced = false }: { reduced?: boolean } = {}): Animation[] {
	if (reduced || !motionEnabled() || !root.isConnected) return []
	const k = layoutScale(root)
	const view = viewOf(root)
	const now = itemsIn(root)
	const deltas = new Map<HTMLElement, { dx: number; dy: number }>()
	const arrivals: HTMLElement[] = []
	const kept = new Set<string>()
	let longest = 0
	for (const el of now) {
		const key = reorderKey(el)
		if (key == null) continue
		const was = snap.items.get(key)
		const r = el.getBoundingClientRect()
		if (!was) {
			// New since the snapshot (a filter let it back in, the window drew it): it fades in.
			if (meets(r, view)) arrivals.push(el)
			continue
		}
		kept.add(key)
		if (!was.seen) {
			if (meets(r, view)) arrivals.push(el)
			continue
		}
		const dx = (was.left - r.left) / k
		const dy = (was.top - r.top) / k
		deltas.set(el, { dx, dy })
	}
	// An item inside a moving one moves by the difference: its parent's slide carries the rest.
	const slides: [HTMLElement, number, number][] = []
	for (const [el, d] of deltas) {
		let dx = d.dx
		let dy = d.dy
		for (let up = el.parentElement; up && up !== root; up = up.parentElement) {
			const outer = deltas.get(up)
			if (outer) {
				dx -= outer.dx
				dy -= outer.dy
				break
			}
		}
		if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
		slides.push([el, dx, dy])
		longest = Math.max(longest, Math.hypot(dx, dy))
	}
	const leavers = [...snap.items.entries()].filter(([key, it]) => !kept.has(key) && it.seen && !it.el.isConnected)
	if (!slides.length && !arrivals.length && !leavers.length) return []

	const duration = travelDuration(longest)
	const out = Math.round(Math.max(motion.duration.base, duration * EXIT_FACTOR))
	// Styles are read before anything is written (stopReorder removes copies): a read after a write is another style pass.
	const easing = resolveEasing(root, EASE_IN)
	const exit = root.ownerDocument.defaultView?.getComputedStyle(root).getPropertyValue('--parasol-ease-exit').trim() || 'cubic-bezier(0.4, 0, 1, 1)'
	// Before the early return too: with no travel time, a reorder still running is stopped all the same.
	stopReorder(root)
	if (duration <= 0) return []
	const animations: Animation[] = []
	for (const [el, dx, dy] of slides) {
		animations.push(el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration, easing }))
	}
	// One fade per arrival: a card in a column that fades in goes with it.
	const arriving = new Set(arrivals)
	const outer = (el: HTMLElement) => {
		for (let up = el.parentElement; up && up !== root; up = up.parentElement) if (arriving.has(up)) return false
		return true
	}
	for (const el of arrivals.filter(outer)) {
		animations.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: out, easing }))
	}
	// Leavers fade where they were, as copies laid over the layout. The outermost only: a column
	// that leaves takes its cards with it.
	const leaving = new Set(leavers.map(([, it]) => it.el))
	const ghosts: [HTMLElement, Item][] = []
	for (const [, it] of leavers) {
		let inner = false
		for (let up = it.el.parentElement; up; up = up.parentElement) if (leaving.has(up)) inner = true
		if (inner) continue
		const ghost = ghostOf(it.homes.find((h) => h.isConnected && root.contains(h)) ?? root, it, k)
		if (ghost) ghosts.push([ghost, it])
	}
	// Every copy is in the page before any is measured, then all are placed: one layout for them
	// all, not one each (a filter that took 36 rows away cost 36 layouts, ~200 ms on a 5,000-row table).
	const corners = ghosts.map(([ghost]) => ghost.getBoundingClientRect())
	ghosts.forEach(([ghost, it], i) => {
		ghost.style.left = `${(it.left - corners[i].left) / k}px`
		ghost.style.top = `${(it.top - corners[i].top) / k}px`
	})
	for (const [ghost] of ghosts) {
		const a = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: out, easing: exit, fill: 'forwards' })
		const drop = () => ghost.remove()
		a.finished.then(drop, drop)
		animations.push(a)
	}
	running.set(root, animations)
	return animations
}

/** Attributes a leaving copy must not carry: it would count as the item, or take focus and keys. */
const MARKERS = ['id', 'data-row-id', 'data-flip-key', 'data-testid', 'data-drop-group', 'role', 'tabindex', 'aria-selected', 'aria-rowindex', 'aria-labelledby', 'aria-describedby']

/** A copy of an item that left, over its old place, in `layer`, taking no pointer, focus or screen reader. */
function ghostOf(layer: HTMLElement, it: Item, k: number): HTMLElement | null {
	const ghost = it.el.cloneNode(true) as HTMLElement
	for (const el of [ghost, ...ghost.querySelectorAll<HTMLElement>('*')]) {
		for (const name of MARKERS) el.removeAttribute(name)
	}
	ghost.setAttribute('aria-hidden', 'true')
	ghost.setAttribute('data-parasol-leaving', '')
	ghost.inert = true
	Object.assign(ghost.style, {
		position: 'absolute',
		left: '0px',
		top: '0px',
		margin: '0px',
		width: `${it.width / k}px`,
		height: `${it.height / k}px`,
		boxSizing: 'border-box',
		pointerEvents: 'none',
		zIndex: '0',
		translate: 'none',
	})
	// Placed by the caller, over the item's old place from its containing block's corner (measured once all copies are in).
	layer.append(ghost)
	return ghost
}

/**
 * The first render's cascade: the items on screen in `root` (in document order) fade in and rise
 * `STAGGER_RISE_PX`, each a step after the one before, the whole cascade at most `STAGGER_CAP_MS`.
 */
export function staggerIn(root: HTMLElement, { selector = '[data-row-id]', reduced = false }: { selector?: string; reduced?: boolean } = {}): Animation[] {
	if (reduced || !motionEnabled() || !root.isConnected) return []
	const view = viewOf(root)
	const items = [...root.querySelectorAll<HTMLElement>(selector)].filter((el) => meets(el.getBoundingClientRect(), view))
	if (!items.length) return []
	const duration = motion.duration.base
	const step = items.length > 1 ? Math.min(STAGGER_STEP_MS, STAGGER_CAP_MS / (items.length - 1)) : 0
	const easing = resolveEasing(root, EASE_IN)
	const rise = STAGGER_RISE_PX
	return items.map((el, i) =>
		el.animate(
			[
				{ opacity: 0, translate: `0px ${rise}px` },
				{ opacity: 1, translate: '0px 0px' },
			],
			{ duration, delay: Math.round(i * step), easing, fill: 'backwards' },
		),
	)
}
