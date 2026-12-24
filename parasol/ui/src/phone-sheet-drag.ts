/** A finger on a phone's sheet (phone-sheet.ts, which loads this apart): a drag down puts it away, and the page under it stays still. */

/** A drag this far down (of the sheet's height), or this quick (px per ms), puts it away. */
const FAR = 0.3
const FLICK = 0.5

/** Hears the touches on `content`. A `page` (a screen of its own) isn't dragged. */
export function sheetDrag(content: HTMLElement, page: boolean, close: () => void): (event: Event) => void {
	// Its wrapper covers the page, so a finger that finds nothing to scroll in the sheet must not scroll the page under it.
	const scrolls = (target: EventTarget | null) => {
		for (let el = target instanceof Element ? target : null; el && content.contains(el); el = el.parentElement) {
			const { overflowX, overflowY } = getComputedStyle(el)
			if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(overflowY)) return true
			if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(overflowX)) return true
		}
		return false
	}
	let still = false
	let start: { x: number; y: number; at: number } | null = null
	let by = 0
	let dragging = false
	/** Whether a drag that starts here moves the sheet: nothing under the finger has room to scroll up, and it isn't a slider or a field. */
	const movable = (target: EventTarget | null) => {
		if (page || !(target instanceof Element)) return false
		if (target.closest('input, textarea, [role="slider"], [contenteditable="true"], [data-no-sheet-drag]')) return false
		for (let el: Element | null = target; el && content.contains(el); el = el.parentElement) if (el.scrollTop > 0) return false
		return true
	}
	const down = (event: TouchEvent) => {
		const t = event.touches[0]
		still = !scrolls(event.target) && !(event.target instanceof Element && event.target.closest('input, textarea'))
		start = event.touches.length === 1 && t && movable(event.target) ? { x: t.clientX, y: t.clientY, at: event.timeStamp } : null
		by = 0
		dragging = false
	}
	const move = (event: TouchEvent): void => {
		const t = event.touches[0]
		if (still && !dragging && event.cancelable) event.preventDefault()
		if (!start || !t) return
		const dy = t.clientY - start.y
		if (!dragging) {
			if (Math.abs(dy) < 6 && Math.abs(t.clientX - start.x) < 6) return
			// Up scrolls the list, sideways is the row's own.
			if (dy <= 0 || Math.abs(t.clientX - start.x) > dy) return void (start = null)
			dragging = true
			content.style.transition = 'none'
		}
		if (event.cancelable) event.preventDefault()
		by = Math.max(0, dy)
		content.style.translate = `0 ${by}px`
	}
	const up = (event: TouchEvent) => {
		const from = start
		start = null
		if (!dragging || !from) return
		dragging = false
		// The row under the finger isn't pressed by a drag that ends on it.
		if (event.cancelable) event.preventDefault()
		const gone = event.type === 'touchend' && (by > content.offsetHeight * FAR || by / Math.max(1, event.timeStamp - from.at) > FLICK)
		content.style.transition = ''
		content.style.translate = ''
		if (gone) close()
	}
	return (event) => {
		if (event.type === 'touchstart') down(event as TouchEvent)
		else if (event.type === 'touchmove') move(event as TouchEvent)
		else if (event.type !== 'contextmenu') up(event as TouchEvent)
	}
}
