/**
 * A sidebar tree's keys and dragging, for nested SidebarItem rows (a page tree, folders): put
 * `sidebarTree(...)` on the element that holds the rows and `data-tree-node={id}` on each row
 * (spread on the SidebarItem, which passes it to its button).
 *
 * - ↑ and ↓ walk the rows that show, Home and End go to the first and last; → and ← open and close
 *   a row (SidebarItem's own), and on an open row → steps to its first row, on a closed one (or a
 *   row with nothing under it) ← steps out to its parent (the WAI-ARIA tree pattern).
 * - A row drags: dropped on the middle of another row it goes inside it (`inside`, the row ringed),
 *   on its top or bottom edge it goes before or after it (a line shows where). Dropping after an
 *   open row with rows under it puts it first among them. A closed row held over for a moment
 *   opens (`open`). A row never drops into itself or a row under it; `canDrop` can refuse more.
 *   Esc cancels. A press that doesn't move is still the row's click.
 *
 * Pure DOM: the rows' order and nesting are read from the page, so it costs nothing per row and
 * nothing until a key or a press. The app moves what `drop` names.
 *
 * A flat tree (TreeList, which draws only the rows near the screen) has no nesting in the page:
 * what's under what comes from its rows, which TreeList hands over itself (`flat` gives them for a
 * flat list of your own). Its ↑ ↓ → ← are TreeList's own, so they reach rows that aren't drawn; ↑ on
 * its first row and ↓ on its last go on to the rows around it, and Home and End are the walk's,
 * as here (TreeList keeps its first and last rows drawn).
 *
 *   <div {@attach sidebarTree({ drop: (id, to, zone) => move(id, to, zone) })}>
 *     <SidebarItem data-tree-node="a" … />
 */
import type { Attachment } from 'svelte/attachments'
import { dragFrom, holdsTouch, type DragOptions } from '../drag/drag'
import { dropLine, liftGhost, LIFTED } from '../drag/ghost'
import { firstChild, flatIndex, isUnder } from '@parasolui/tree'

export type TreeDropZone = 'before' | 'inside' | 'after'

export type SidebarTreeOptions = {
	/** Whether `id` may land at `to` (`zone`); left out, anywhere but inside itself. */
	canDrop?: (id: string, to: string, zone: TreeDropZone) => boolean
	/** A drop: put `id` before, inside (last) or after `to`. */
	drop: (id: string, to: string, zone: TreeDropZone) => void
	/** Opens a closed row the drag has been held over (its rows show, so the drag can go among them). */
	open?: (id: string) => void
	/** Off: keys only, no dragging (a reader who can't move things). */
	draggable?: boolean
	/**
	 * On a touch screen a row drags only once held still a moment, so a swipe scrolls the sidebar
	 * (DragOptions.hold). Default true; pass what a long press does (close the row's menu that the
	 * long press opened) to undo it when the held finger moves on to drag.
	 */
	hold?: DragOptions['hold']
	/**
	 * A flat tree's rows as they show, in order (@parasolui/tree's flat rows): which rows are under
	 * which is read from them, since a flat tree's rows aren't nested in the page. A TreeList hands
	 * over its own, so this is only for a flat list of your own. Rows not in the list (other rows
	 * of the sidebar) are read from the page as before.
	 */
	flat?: () => readonly { key: string; depth: number; empty?: true }[] | null | undefined
}

const ROW = '[data-tree-node]'

type FlatKeyed = readonly { key: string; depth: number; empty?: true }[]
/** Flat lists in the page (TreeList's), by the element that holds their rows. */
const flatLists = new WeakMap<Element, () => FlatKeyed | undefined>()
/**
 * Hands sidebarTree a flat list's rows (TreeList does this on the list its rows go in), so a drag
 * from one of them reads what's under what from them (undefined while its rows nest, in a rail).
 * Returns the undo.
 */
export function flatRowsOf(list: Element, rows: () => FlatKeyed | undefined): () => void {
	flatLists.set(list, rows)
	return () => {
		if (flatLists.get(list) === rows) flatLists.delete(list)
	}
}
/** The flat list a row is drawn in, if it's in one. */
const flatListOf = (row: Element) => {
	const list = row.closest('li')?.parentElement
	return list ? flatLists.get(list)?.() : undefined
}
/** The row a nested row sits under, if any: the row of the list item around its own. */
const parentRow = (row: HTMLElement) => row.closest('li')?.parentElement?.closest('li')?.querySelector<HTMLElement>(`:scope > ${ROW}`) ?? null
/** An open nested row's first row. */
const firstRow = (row: HTMLElement) => row.closest('li')?.querySelector<HTMLElement>(`:scope > ul ${ROW}`) ?? null
/** How long a drag rests over a closed row before it opens, ms. */
const OPEN_AFTER = 650

const shown = (el: HTMLElement) => el.offsetParent !== null || el.getClientRects().length > 0
const idOf = (el: Element) => (el as HTMLElement).dataset.treeNode ?? ''
/** The rows nested under a row: the ones inside its list item. */
const under = (row: HTMLElement, other: HTMLElement) => {
	const li = row.closest('li')
	return !!li && li !== other.closest('li') && li.contains(other)
}

/** The nearest element above `el` that scrolls up and down. */
export function scrollerOf(el: HTMLElement): HTMLElement | null {
	for (let p = el.parentElement; p; p = p.parentElement) {
		const o = getComputedStyle(p).overflowY
		if (o === 'auto' || o === 'scroll') return p
	}
	return null
}

/** The next row to focus for a key, or null when the key isn't one the tree takes. */
export function treeKeyTarget(rows: HTMLElement[], from: HTMLElement, key: string): HTMLElement | null {
	const at = rows.indexOf(from)
	if (at < 0) return null
	if (key === 'ArrowDown') return rows[Math.min(rows.length - 1, at + 1)]
	if (key === 'ArrowUp') return rows[Math.max(0, at - 1)]
	if (key === 'Home') return rows[0]
	if (key === 'End') return rows[rows.length - 1]
	return null
}

/** Where a drop over `y` lands among `rows` (each with its box), or null. */
export function treeDropSpot(rows: { id: string; top: number; bottom: number; open: boolean; first?: string }[], y: number): { to: string; zone: TreeDropZone } | null {
	if (!rows.length) return null
	const r = rows.find((x) => y >= x.top && y < x.bottom) ?? (y < rows[0].top ? rows[0] : rows[rows.length - 1])
	const f = (y - r.top) / (r.bottom - r.top)
	const zone: TreeDropZone = f < 0.25 ? 'before' : f > 0.75 ? 'after' : 'inside'
	// After an open row with rows under it: first among them, where the line shows.
	if (zone === 'after' && r.open && r.first) return { to: r.first, zone: 'before' }
	return { to: r.id, zone }
}

export function sidebarTree(opts: SidebarTreeOptions): Attachment<HTMLElement> {
	return (box) => {
		const rows = () => [...box.querySelectorAll<HTMLElement>(ROW)].filter(shown)
		// The flat rows and where each is, kept while the list is the same one.
		let model: { rows: NonNullable<ReturnType<NonNullable<SidebarTreeOptions['flat']>>>; at: Map<string, number> } | null = null
		const flat = (row: Element) => {
			const list = opts.flat?.() ?? flatListOf(row)
			if (!list) return (model = null)
			if (model?.rows !== list) model = { rows: list, at: flatIndex(list) }
			return model
		}

		const onkey = (e: KeyboardEvent) => {
			if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
			const from = (e.target as HTMLElement).closest<HTMLElement>(ROW)
			if (!from || !box.contains(from)) return
			// → and ← step in and out of nested rows (a flat list's own are TreeList's, and SidebarItem's open and close first).
			const nested = !flatListOf(from)
			const to =
				e.key === 'ArrowRight' ? (nested && from.getAttribute('aria-expanded') === 'true' ? firstRow(from) : null)
				: e.key === 'ArrowLeft' ? (nested && from.getAttribute('aria-expanded') !== 'true' ? parentRow(from) : null)
				: treeKeyTarget(rows(), from, e.key)
			if (!to || !box.contains(to)) return
			e.preventDefault()
			to.focus()
			to.scrollIntoView({ block: 'nearest' })
		}

		const onpress = (e: PointerEvent) => {
			if (opts.draggable === false || e.button !== 0) return
			const t = e.target as HTMLElement
			const el = t.closest<HTMLElement>(ROW)
			// The chevron and the ⋯ menu stay buttons of their own.
			if (!el || !box.contains(el) || t.closest('.parasol-sidebar-disclose, .parasol-sidebar-menu')) return
			const id = idOf(el)
			let ghost: ReturnType<typeof liftGhost> | undefined
			let line: ReturnType<typeof dropLine> | undefined
			let spot: { to: string; zone: TreeDropZone } | null = null
			let ringed: HTMLElement | null = null
			let hold: { id: string; timer: ReturnType<typeof setTimeout> } | null = null
			const ring = (r: HTMLElement | null) => {
				if (ringed === r) return
				ringed?.removeAttribute('data-drop-inside')
				ringed = r
				r?.setAttribute('data-drop-inside', '')
			}
			const wait = (r: HTMLElement | null) => {
				const rid = r ? idOf(r) : null
				if (hold?.id === rid) return
				if (hold) clearTimeout(hold.timer)
				hold = null
				if (!r || !rid || !opts.open || r.getAttribute('aria-expanded') !== 'false') return
				hold = { id: rid, timer: setTimeout(() => opts.open?.(rid), OPEN_AFTER) }
			}
			dragFrom(e, {
				scroller: scrollerOf(box),
				hold: opts.hold ?? true,
				start: () => {
					ghost = liftGhost([el], e, { axis: 'y', strip: ['data-tree-node'] })
					line = dropLine(el)
					el.classList.add(LIFTED)
				},
				move: (ev) => {
					ghost?.move(ev)
					// Not itself, nor anything under it: by the flat rows when both are in them, else by the page's nesting.
					const m = flat(el)
					const mine = m?.at.get(id)
					const below = (r: HTMLElement) => {
						const other = mine === undefined ? undefined : m!.at.get(idOf(r))
						return other === undefined ? under(el, r) : isUnder(m!.rows, mine!, other)
					}
					const els = rows().filter((r) => r !== el && !below(r))
					const boxes = els.map((r) => {
						const b = r.getBoundingClientRect()
						const open = r.getAttribute('aria-expanded') === 'true'
						const i = m?.at.get(idOf(r))
						const first = !open ? undefined : i === undefined ? r.closest('li')?.querySelector<HTMLElement>(`:scope > ul ${ROW}`)?.dataset.treeNode : firstChild(m!.rows, i)?.key
						return { id: idOf(r), top: b.top, bottom: b.bottom, open: first !== undefined, first, el: r, box: b }
					})
					const s = treeDropSpot(boxes, ev.clientY)
					spot = s && s.to !== id && (!opts.canDrop || opts.canDrop(id, s.to, s.zone)) ? s : null
					const target = spot ? boxes.find((b) => b.id === spot!.to) : undefined
					ring(spot?.zone === 'inside' && target ? target.el : null)
					wait(spot?.zone === 'inside' && target ? target.el : null)
					if (spot && target && spot.zone !== 'inside') line?.show({ x: target.box.left, y: (spot.zone === 'before' ? target.box.top : target.box.bottom) - 1, w: target.box.width, h: 2 })
					else line?.hide()
				},
				end: (dragged, _ev, cancelled) => {
					const moves = dragged && !!spot && !cancelled
					ghost?.drop(moves ? () => box.querySelector(`${ROW}[data-tree-node="${CSS.escape(id)}"]`) : 'start')
					line?.remove()
					el.classList.remove(LIFTED)
					ring(null)
					wait(null)
					if (moves && spot) opts.drop(id, spot.to, spot.zone)
				},
			})
		}

		box.addEventListener('keydown', onkey)
		box.addEventListener('pointerdown', onpress)
		// A TreeList inside leaves Home and End to this walk.
		box.setAttribute('data-sidebar-tree', '')
		// A held touch keeps the sidebar from scrolling while it drags.
		const unhold = opts.draggable === false ? null : holdsTouch(box)
		return () => {
			box.removeEventListener('keydown', onkey)
			box.removeEventListener('pointerdown', onpress)
			box.removeAttribute('data-sidebar-tree')
			unhold?.()
		}
	}
}
