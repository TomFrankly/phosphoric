/**
 * Box selection for any list or grid of items: press anywhere that isn't an item or a control and
 * drag a box; every item it touches is selected, live, as the box changes. ⇧ or ⌘ adds to what was
 * selected. Near the edge of a scrolling list the list scrolls and the box keeps growing from where
 * it began. A press there without a drag lets go of the selection, as a click on empty space does
 * in Finder. The views' layouts (@parasolui/views) and an app's own long list (a subtitle editor's lines)
 * use it.
 *
 *   <div {@attach boxSelect({ items: () => ids, selected: () => sel, select: (ids) => (sel = ids), clear: () => (sel = []) })}>
 *     {#each drawn as it (it.id)}<div data-item-id={it.id}>…</div>{/each}
 *   </div>
 *
 * Items are found by an attribute (`data-item-id` unless `attr` says otherwise). A long list that
 * draws only the items near the screen (RowWindow) still works: an item the box took in that has
 * since scrolled out of the drawn part stays taken, and so does every undrawn item between two
 * taken ones, since the box covers everything between them. `items` gives every item in order,
 * drawn or not.
 */

export type BoxSelectOptions = {
	/** Every item's id, in order, drawn or not. */
	items: () => readonly string[]
	/** What is selected now (kept, with the box's items added, when ⇧ or ⌘ is held). */
	selected: () => readonly string[]
	/** Selects these ids (in the items' order), as the box changes. */
	select: (ids: string[]) => void
	/** A click on empty space with no drag: let go of the selection. */
	clear?: () => void
	/** The data attribute an item carries its id in, as a dataset key (`itemId` for `data-item-id`). */
	attr?: string
	/** Presses on these are someone else's, besides items and controls. */
	ignore?: string
	/** A class for the box, for an app's own look (it is drawn in the kit's look without one). */
	boxClass?: string
	/** The press became a box (it moved past a few pixels): drop any other kind of selection. */
	onstart?: () => void
	/** Whether a press may start a box now (false while typing, say). */
	enabled?: () => boolean
	/** A press on an item's own empty space (not a control in it) starts a box too: for a list whose
	 *  items are mostly fields, with little room between them (a transcript's lines). */
	fromItems?: boolean
}

/** Presses that are someone else's: a control, a typed value, a column's header. */
const CONTROLS = 'button, a, input, textarea, select, label, [contenteditable="true"], [role="columnheader"], [role="separator"], [role="spinbutton"], [data-no-marquee]'
/** How far the pointer moves before a press becomes a box. */
const SLOP = 4
/** How near the edge of a scrolling view the pointer has to be to scroll it, and how fast at most. */
const EDGE = 32
const SPEED = 18

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/** The element that scrolls under `el`, up to `root`. */
function scrollerOf(el: HTMLElement, root: HTMLElement): HTMLElement {
	for (let n: HTMLElement | null = el; n && n !== root.parentElement; n = n.parentElement) {
		const s = getComputedStyle(n)
		if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (n.scrollHeight > n.clientHeight || n.scrollWidth > n.clientWidth)) return n
	}
	return root
}

/** True when the press was on a scrollbar of `el` (outside its client box). */
function onScrollbar(e: PointerEvent, el: HTMLElement) {
	if (!el.clientWidth && !el.clientHeight) return false
	const r = el.getBoundingClientRect()
	return e.clientX >= r.left + el.clientLeft + el.clientWidth || e.clientY >= r.top + el.clientTop + el.clientHeight
}

/** The kit's look for the box: the accent's edge over a wash of it. */
const BOX_STYLE =
	'position:fixed;z-index:var(--parasol-z-menu,70);pointer-events:none;border:1px solid color-mix(in oklab, var(--primary) 70%, transparent);border-radius:var(--parasol-radius-2,2px);background:color-mix(in oklab, var(--primary) 12%, transparent)'

export function boxSelect(opts: BoxSelectOptions) {
	const attr = opts.attr ?? 'itemId'
	const itemSel = `[data-${kebab(attr)}]`
	const notHere = [opts.fromItems ? '' : itemSel, CONTROLS, opts.ignore].filter(Boolean).join(', ')
	return (root: HTMLElement) => {
		function down(e: PointerEvent) {
			if (e.button !== 0 || e.pointerType === 'touch') return
			if (opts.enabled && !opts.enabled()) return
			const t = e.target as HTMLElement
			if (!root.contains(t) || t.closest(notHere)) return
			if (onScrollbar(e, t)) return
			const sc = scrollerOf(t, root)
			e.preventDefault()
			root.focus({ preventScroll: true })
			const add = e.shiftKey || e.metaKey || e.ctrlKey
			const base = add ? [...opts.selected()] : []
			// Where the box began, in the scroller's content, so scrolling moves it with the content.
			const sx = e.clientX + sc.scrollLeft
			const sy = e.clientY + sc.scrollTop
			let px = e.clientX
			let py = e.clientY
			let box: HTMLDivElement | null = null
			/** Items the box has taken in this drag, drawn or not. */
			const boxed = new Set<string>()
			let raf = 0
			let last: string[] = [...opts.selected()]

			const update = () => {
				const x0 = sx - sc.scrollLeft
				const y0 = sy - sc.scrollTop
				const l = Math.min(x0, px)
				const t = Math.min(y0, py)
				const r = Math.max(x0, px)
				const b = Math.max(y0, py)
				if (!box) {
					opts.onstart?.()
					box = document.createElement('div')
					box.style.cssText = BOX_STYLE
					box.className = ['parasol-box-select', opts.boxClass].filter(Boolean).join(' ')
					box.dataset.testid = 'marquee'
					document.body.append(box)
				}
				// Drawn only inside the scrolling view, not over a toolbar or past the edges.
				const v = sc.getBoundingClientRect()
				const cl = Math.max(l, v.left)
				const ct = Math.max(t, v.top)
				Object.assign(box.style, { left: `${cl}px`, top: `${ct}px`, width: `${Math.max(0, Math.min(r, v.right) - cl)}px`, height: `${Math.max(0, Math.min(b, v.bottom) - ct)}px` })
				const hit = new Set(base)
				const drawn = new Set<string>()
				for (const el of root.querySelectorAll<HTMLElement>(itemSel)) {
					const id = el.dataset[attr]!
					drawn.add(id)
					const q = el.getBoundingClientRect()
					if (q.right >= l && q.left <= r && q.bottom >= t && q.top <= b) {
						hit.add(id)
						boxed.add(id)
					} else boxed.delete(id)
				}
				const all = opts.items()
				let lo = -1
				let hi = -1
				all.forEach((id, i) => {
					if (!drawn.has(id) && boxed.has(id)) hit.add(id)
					if (boxed.has(id) && hit.has(id)) {
						if (lo < 0) lo = i
						hi = i
					}
				})
				for (let i = lo + 1; lo >= 0 && i < hi; i++) if (!drawn.has(all[i])) hit.add(all[i])
				const ids = all.filter((id) => hit.has(id))
				if (ids.length !== last.length || ids.some((id, i) => last[i] !== id)) {
					last = ids
					opts.select(ids)
				}
			}

			// Scrolls while the pointer is near (or past) an edge of the scrolling view.
			const tick = () => {
				const v = sc.getBoundingClientRect()
				const by = (p: number, lo: number, hi: number) => (p < lo + EDGE ? -Math.min(SPEED, lo + EDGE - p) : p > hi - EDGE ? Math.min(SPEED, p - (hi - EDGE)) : 0)
				const dx = sc.scrollWidth > sc.clientWidth ? by(px, v.left, v.right) : 0
				const dy = sc.scrollHeight > sc.clientHeight ? by(py, v.top, v.bottom) : 0
				if (dx || dy) {
					sc.scrollLeft += dx
					sc.scrollTop += dy
					update()
				}
				raf = requestAnimationFrame(tick)
			}

			const move = (ev: PointerEvent) => {
				px = ev.clientX
				py = ev.clientY
				if (!box && Math.hypot(px - e.clientX, py - e.clientY) < SLOP) return
				if (!box) raf = requestAnimationFrame(tick)
				update()
			}
			const up = () => {
				removeEventListener('pointermove', move)
				removeEventListener('pointerup', up)
				removeEventListener('pointercancel', up)
				cancelAnimationFrame(raf)
				if (box) box.remove()
				// A click on empty space (no box) lets go of the selection.
				else if (!add) opts.clear?.()
			}
			addEventListener('pointermove', move)
			addEventListener('pointerup', up)
			addEventListener('pointercancel', up)
		}
		root.addEventListener('pointerdown', down)
		return () => root.removeEventListener('pointerdown', down)
	}
}
