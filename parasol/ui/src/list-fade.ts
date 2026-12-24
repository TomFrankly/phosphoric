// The launcher's scrolling lists (the flow list, ⌘K, the run's choices, picker, icon/cover
// and Jump lists): a soft fade on the top or bottom edge while rows are clipped on that side,
// and keyboard selection that keeps the picked row clear of the fade. The same rules as the
// content editor's / and @ menu (MentionPopover.svelte): a fade shows only while that side is
// clipped, the first row scrolls the list all the way to the top (so the fade goes away and the
// row is not hidden under it), the last all the way to the bottom, and any other row is kept the
// fade's height plus its own from the edge it's moving toward (virtual.ts's revealSpan), headings
// or not. revealRow does the same sideways for a horizontal strip (axis 'x': the run's property
// rail, whose fade is edge-fade.ts's).
//
// The fade is a mask on the scroller, so it works on any background. The mask leaves the
// scrollbar out, which keeps the scrollbar solid.
//
// Popup scale: scrollTop, offsetHeight and the mask are layout px; row rects are screen px
// and are converted with the scroller's own paint scale before they're compared to scrollTop.
import type { Attachment } from 'svelte/attachments'
import { revealSpan } from './virtual'

/** How tall the edge fade is, layout px. A keyboard-picked row is kept this far from an edge. */
export const LIST_FADE_PX = 32

/** Which ends of a vertically scrolled box are clipped. */
export function clippedEnds(el: {
	scrollTop: number
	scrollHeight: number
	clientHeight: number
}): { top: boolean; bottom: boolean } {
	const max = el.scrollHeight - el.clientHeight
	if (max <= 1) return { top: false, bottom: false }
	const at = el.scrollTop
	return { top: at > 1, bottom: at < max - 1 }
}

/**
 * The mask for a list clipped at its top, bottom, both or neither (null: no mask). `gutter` is
 * the scrollbar's width in layout px; that strip on the right stays unmasked.
 */
export function listMask(
	top: boolean,
	bottom: boolean,
	gutter = 0,
): { image: string; size: string; position: string } | null {
	if (!top && !bottom) return null
	const from = top ? `transparent, #000 ${LIST_FADE_PX}px` : '#000'
	const to = bottom ? `#000 calc(100% - ${LIST_FADE_PX}px), transparent` : '#000'
	const fade = `linear-gradient(to bottom, ${from}, ${to})`
	if (gutter <= 0) return { image: fade, size: '100% 100%', position: '0 0' }
	return {
		image: `${fade}, linear-gradient(#000, #000)`,
		size: `calc(100% - ${gutter}px) 100%, ${gutter}px 100%`,
		position: '0 0, 100% 0',
	}
}

function gutterOf(el: HTMLElement): number {
	const style = getComputedStyle(el)
	const borders =
		(parseFloat(style.borderLeftWidth) || 0) +
		(parseFloat(style.borderRightWidth) || 0)
	return Math.max(0, el.offsetWidth - el.clientWidth - borders)
}

/** What `listFade` does on a scroller. */
export type ListFadeOptions = {
	/** Fade the clipped ends (the default). Off for a wide surface (a view's cards or rows), where a fade distracts more than it helps. */
	fade?: boolean
	/**
	 * Inset the scroller this far (px, or a CSS length such as `var(--parasol-space-1-5)`) from its
	 * container's top and bottom, so a row the edge cuts off doesn't touch the container's edge.
	 * The content isn't padded: it still scrolls right up to the scroller's edge. 4 to 8px.
	 */
	gap?: number | string
}

/** A container's edge-fade setting (ListPane's, Sidebar's, ViewHost's `edgeFade`): on or off, or listFade's options with a gap. */
export type EdgeFade = boolean | ListFadeOptions

/** listFade's options for an `EdgeFade` setting. */
export const edgeFadeOptions = (edge: EdgeFade): ListFadeOptions => (typeof edge === 'boolean' ? { fade: edge } : edge)

/** How far from each end a keyboard-picked row is kept, per scroller with `listFade`. */
const clearance = new WeakMap<HTMLElement, () => number>()

/**
 * How far from an end `revealRow` keeps a picked row in `list`: the fade's height while
 * `listFade` fades it, its `gap` when it doesn't, and the fade's height for a list without it.
 */
export function listEdge(list: HTMLElement | null | undefined): number {
	const edge = list && clearance.get(list)
	return edge ? edge() : LIST_FADE_PX
}

/** Which ends were clipped when the mask was last set, per scroller. */
const painted = new WeakMap<HTMLElement, number>()

/**
 * Sets the mask for the ends clipped now. Unless `resized` (the scrollbar's width may have
 * changed), a scroll or a change of rows that leaves the same ends clipped reads three sizes and
 * writes nothing: no getComputedStyle for the gutter, no style or attribute touched.
 */
function paint(el: HTMLElement, resized = false) {
	const { top, bottom } = clippedEnds(el)
	const ends = (top ? 1 : 0) | (bottom ? 2 : 0)
	if (!resized && painted.get(el) === ends) return
	painted.set(el, ends)
	const mask = listMask(top, bottom, gutterOf(el))
	const image = mask?.image ?? ''
	if (el.style.maskImage !== image) {
		el.style.maskImage = image
		el.style.maskSize = mask?.size ?? ''
		el.style.maskPosition = mask?.position ?? ''
		el.style.maskRepeat = mask ? 'no-repeat' : ''
	}
	el.toggleAttribute('data-fade-top', top)
	el.toggleAttribute('data-fade-bottom', bottom)
}

/**
 * Fade the clipped ends of the scroller it's attached to. Repaints on scroll, on a resize and
 * when the rows change. Sets data-fade-top / data-fade-bottom while each fade shows.
 * `{ fade: false }` leaves the ends unfaded; `gap` insets the scroller from its container (see
 * ListFadeOptions). Either way `revealRow` keeps a picked row clear of what the list has.
 */
export function listFade({ fade = true, gap = 0 }: ListFadeOptions = {}): Attachment<HTMLElement> {
	return (node) => {
		const inset = typeof gap === 'number' ? (gap > 0 ? `${gap}px` : '') : gap
		node.style.marginBlock = inset
		// A CSS length is read back when a row is revealed, never while the list mounts.
		const gapPx = () => (typeof gap === 'number' ? Math.max(0, gap) : parseFloat(getComputedStyle(node).marginTop) || 0)
		if (!fade) {
			clearance.set(node, gapPx)
			return () => {
				clearance.delete(node)
				node.style.marginBlock = ''
			}
		}
		clearance.set(node, () => LIST_FADE_PX)
		let frame = 0
		const update = () => {
			frame = 0
			paint(node)
		}
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(update)
		}
		// Scroll repaints at once, so the fade never lags a frame behind the rows. In the capture
		// phase, so it reads the scroller before another scroll listener on it (a row window) draws
		// rows, while the layout is still the last frame's.
		const onScroll = () => paint(node)
		node.addEventListener('scroll', onScroll, { passive: true, capture: true })
		node.addEventListener('load', schedule, true)
		// A resize observer's first callback comes in the same frame as the attach, after layout and
		// before paint, so the first measurement costs no forced layout and the fade is there on the
		// first paint. It measures at once: layout is clean there, and a mask changes only paint.
		const resize = new ResizeObserver(() => {
			if (frame) cancelAnimationFrame(frame)
			frame = 0
			paint(node, true)
		})
		resize.observe(node)
		const mutations = new MutationObserver(schedule)
		mutations.observe(node, { childList: true, subtree: true })
		return () => {
			if (frame) cancelAnimationFrame(frame)
			painted.delete(node)
			clearance.delete(node)
			node.removeEventListener('scroll', onScroll, { capture: true })
			node.removeEventListener('load', schedule, true)
			resize.disconnect()
			mutations.disconnect()
			node.style.marginBlock = ''
			node.style.maskImage = ''
			node.style.maskSize = ''
			node.style.maskPosition = ''
			node.style.maskRepeat = ''
			node.removeAttribute('data-fade-top')
			node.removeAttribute('data-fade-bottom')
		}
	}
}

/** Which way `revealRow` scrolls: 'y' for a list, 'x' for a strip of chips (the run's rail). */
export type RevealAxis = 'x' | 'y'

/**
 * Scroll `list` so the selected `row` shows clear of the edge fades: `fade` layout px (by default
 * what `listEdge` gives: the fade's height, or the gap of a list whose fade is off) plus the row's
 * own size from the edge it's moving toward (`revealSpan`), so the next row shows past it whether
 * a heading comes between or not. The first row (of those matching `rows`) scrolls the list to its
 * very start, the last to its very end. A row under the pointer is left where it is: hover never
 * scrolls.
 *
 * `axis: 'x'` does the same sideways (scrollLeft), for a horizontal strip.
 */
export function revealRow(
	list: HTMLElement | null,
	row: Element | null | undefined,
	rows = '[role="option"]',
	{ axis = 'y', fade = listEdge(list) }: { axis?: RevealAxis; fade?: number } = {},
): void {
	if (!list || !(row instanceof HTMLElement) || !list.contains(row)) return
	if (row.matches(':hover')) return
	const x = axis === 'x'
	const key = x ? 'scrollLeft' : 'scrollTop'
	const all = [...list.querySelectorAll<HTMLElement>(rows)]
	const index = all.indexOf(row)
	if (index === 0) {
		list[key] = 0
		return
	}
	if (index === all.length - 1) {
		list[key] = x ? list.scrollWidth : list.scrollHeight
		return
	}
	const box = list.getBoundingClientRect()
	const boxSize = x ? box.width : box.height
	// Rects are screen px; scroll offsets are layout px (the popup can be scaled).
	const toLayout = boxSize > 0 ? (x ? list.offsetWidth : list.offsetHeight) / boxSize : 1
	const scroll = list[key]
	const client = x ? list.clientWidth : list.clientHeight
	const rect = row.getBoundingClientRect()
	const offsetOf = (screen: number) => scroll + (screen - (x ? box.left : box.top)) * toLayout
	const to = revealSpan({
		top: offsetOf(x ? rect.left : rect.top),
		bottom: offsetOf(x ? rect.right : rect.bottom),
		scrollTop: scroll,
		viewport: client,
		fade,
		max: (x ? list.scrollWidth : list.scrollHeight) - client,
	})
	if (to !== null) list[key] = to
}
