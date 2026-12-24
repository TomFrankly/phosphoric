/**
 * A tab row that scrolls sideways (a dock's tabs, Parasol UI rule 20): no scrollbar, a fade on each
 * side that has more, the open tab kept in view with its neighbour peeking past the fade, and a
 * plain wheel over the row scrolls it sideways.
 */

/** The fade's width at a side with more (px). */
export const FADE = 24
/** How much of the next tab stays in view past the fade (px). */
export const PEEK = 14

/** Which sides of the row have more to scroll to. */
export function scrollEdges(list: HTMLElement): { start: boolean; end: boolean } {
	const max = list.scrollWidth - list.clientWidth
	return { start: max > 1 && list.scrollLeft > 1, end: max > 1 && list.scrollLeft < max - 1 }
}

/** The row's mask for those sides (a mask reads alpha only, so any solid colour does). */
export function fadeMask({ start, end }: { start: boolean; end: boolean }): string {
	if (!start && !end) return 'none'
	const from = start ? `transparent, black ${FADE}px` : 'black'
	const to = end ? `black calc(100% - ${FADE}px), transparent` : 'black'
	return `linear-gradient(to right, ${from}, ${to})`
}

/**
 * Scrolls `item` (a direct child of `list`) into view with its neighbour peeking; the first and
 * last items go flush to the row's ends.
 */
export function revealItem(list: HTMLElement, item: HTMLElement, smooth: boolean) {
	const max = list.scrollWidth - list.clientWidth
	if (max <= 1) return
	const first = !item.previousElementSibling || item.previousElementSibling.matches('[data-strip-skip]')
	const last = !item.nextElementSibling
	const left = first ? 0 : item.offsetLeft - FADE - PEEK
	const right = last ? list.scrollWidth : item.offsetLeft + item.offsetWidth + FADE + PEEK
	let to = list.scrollLeft
	if (left < to) to = left
	else if (right > to + list.clientWidth) to = right - list.clientWidth
	to = Math.max(0, Math.min(max, to))
	if (Math.abs(to - list.scrollLeft) > 0.5) list.scrollTo({ left: to, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' })
}

/** A plain (vertical) wheel over the row scrolls it sideways while there is somewhere to go. */
export function wheelSideways(event: WheelEvent, list: HTMLElement) {
	if (event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
	const max = list.scrollWidth - list.clientWidth
	if (max <= 1) return
	const at = list.scrollLeft
	if ((event.deltaY < 0 && at <= 0) || (event.deltaY > 0 && at >= max)) return
	event.preventDefault()
	list.scrollLeft += event.deltaY
}

function reducedMotion() {
	return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
