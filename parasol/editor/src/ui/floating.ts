/**
 * The floating menus' placing: drawn at the shell's root so no pane clips them, kept inside the
 * part of the editor's pane that shows.
 *
 * Split out of PageEditor.svelte in the restructure.
 */

import { fixedFrameOf, markPaperMenu, toFixedFrame } from '@parasolui/ui/overlay'

/**
 * Draws a floating menu at the shell's root (the `.parasol-desktop` around `near`), so no pane clips it.
 * On a paper sheet (unless it says `data-parasol-paper-menus="app"`), the menu is marked to take
 * the paper's look (@parasolui/ui/overlay).
 */
export function floating(node: HTMLElement, near: HTMLElement) {
	floatingHost(near).append(node)
	let unmark = markPaperMenu(node, near)
	return {
		update(next: HTMLElement) {
			unmark()
			unmark = markPaperMenu(node, next)
		},
		destroy: () => {
			unmark()
			node.remove()
		},
	}
}

/** Where `floating` draws a menu for `near`: the shell's root around it, or the page. */
export function floatingHost(near: Element): HTMLElement {
	return near.closest<HTMLElement>('.parasol-desktop') ?? document.body
}

/**
 * `left`/`top` for a menu `floating` draws for `near`, from window pixels. The menus are
 * `position: fixed`, and an embedder's transform or containment (a demo in a frame) is what they
 * are placed against then, so window pixels are moved into that frame (fixedFrameOf).
 */
export function fixedAt(near: Element, left: number, top: number): string {
	const at = toFixedFrame(fixedFrameOf(floatingHost(near)), { left, top })
	return `left:${Math.round(at.left)}px;top:${Math.round(at.top)}px`
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v))

/** A rectangle in window pixels. */
export interface Area {
	left: number
	top: number
	right: number
	bottom: number
}

/**
 * The window, less what is outside the DesktopShell around `el`: a shell partway down a page, or
 * in a clipped frame, keeps the editor's menus inside it, as the kit's own popups are.
 */
export function windowArea(el: Element | null): Area {
	const area: Area = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
	const shell = el?.closest('[data-parasol-desktop-shell]')
	if (!shell) return area
	const r = shell.getBoundingClientRect()
	return { left: Math.max(area.left, r.left), top: Math.max(area.top, r.top), right: Math.min(area.right, r.right), bottom: Math.min(area.bottom, r.bottom) }
}

/**
 * The part of the window where `el` can be seen: the window (inside its shell), less every ancestor (and `el`) that
 * clips its content. An ancestor clips only in a direction its content overflows, so a code block
 * that only scrolls sideways doesn't box a bar in from above and below.
 */
export function paneArea(el: Element | null): Area {
	const area = windowArea(el)
	for (let a = el; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
		const style = getComputedStyle(a)
		const clipsY = style.overflowY !== 'visible' && a.scrollHeight > a.clientHeight
		const clipsX = style.overflowX !== 'visible' && a.scrollWidth > a.clientWidth
		if (!clipsX && !clipsY) continue
		const r = a.getBoundingClientRect()
		const top = r.top + a.clientTop
		const left = r.left + a.clientLeft
		if (clipsY) {
			area.top = Math.max(area.top, top)
			area.bottom = Math.min(area.bottom, top + a.clientHeight)
		}
		if (clipsX) {
			area.left = Math.max(area.left, left)
			area.right = Math.min(area.right, left + a.clientWidth)
		}
	}
	return area
}

/** The space kept between a bar and the area's edges. */
const EDGE = 8

/**
 * Where a bar `size` big goes over `box` (the selection, a link), inside `area`: centred above it
 * (`above` pixels from its top to the bar's top), below it when there's no room above, and hidden
 * while the box is scrolled out of the area (the bar is kept, so it comes back with it).
 */
export function placeBar(box: Area, area: Area, size: { width: number; height: number }, above = size.height + 6, gap = 6) {
	const hidden = box.bottom <= area.top || box.top >= area.bottom || box.right <= area.left || box.left >= area.right
	const left = clamp((box.left + box.right) / 2 - size.width / 2, area.left + EDGE, area.right - size.width - EDGE)
	const over = box.top - above
	const top = over >= area.top + EDGE ? over : clamp(box.bottom + gap, area.top + EDGE, area.bottom - size.height - EDGE)
	return { left, top, hidden }
}

/**
 * Where a card `size` big goes under `box` (a hovered link), inside `area`: from the box's left
 * edge, `gap` below it, or above it when there's no room below.
 */
export function placeBelow(box: Area, area: Area, size: { width: number; height: number }, gap = 6) {
	const hidden = box.bottom <= area.top || box.top >= area.bottom
	const left = clamp(box.left, area.left + EDGE, area.right - size.width - EDGE)
	const under = box.bottom + gap
	const top = under + size.height <= area.bottom - EDGE ? under : Math.max(area.top + EDGE, box.top - gap - size.height)
	return { left, top, hidden }
}
