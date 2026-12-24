/**
 * When a tooltip may show, for every tooltip in the app:
 *
 * - **Show tooltips** is the app's switch (`tooltips.enabled`, for a Settings row): off, none shows.
 * - Not while its trigger's own menu or popover is open (`aria-expanded="true"` with
 *   `aria-haspopup`, or a combobox): the menu is what you're looking at. A button that folds or hides
 *   a part of the page (Hide sidebar, Collapse) is expanded with nothing over it, and keeps its tip.
 * - Not right after you come back to the window from another tab or app, until the pointer moves:
 *   the browser hands focus and a mouseenter back to the control you left, and no one asked.
 *
 * Plain state, so ShellTooltipHost (shellTooltip) and the Bits UI Tooltip both read it.
 */

export const tooltips = $state({
	/** Show tooltips: the app's setting, on by default. The app keeps it with its other settings. */
	enabled: true,
})

/** The window was left (another tab or app) and the pointer hasn't moved since it came back. */
let away = false
let leftAt: { x: number; y: number } | null = null
let last: { x: number; y: number } | null = null
const watched = new WeakSet<Window>()

/** Starts watching the window for leaving and coming back (once per window). */
export function watchTooltipWindow(win: Window = window): void {
	if (watched.has(win)) return
	watched.add(win)
	const leave = () => {
		away = true
		leftAt = last
	}
	win.addEventListener('blur', leave)
	win.document.addEventListener('visibilitychange', () => {
		if (win.document.visibilityState === 'hidden') leave()
	})
	win.addEventListener(
		'pointermove',
		(event) => {
			last = { x: event.clientX, y: event.clientY }
			// A move the browser sends on return, with the pointer where it was, isn't the user's.
			if (away && (!leftAt || leftAt.x !== event.clientX || leftAt.y !== event.clientY)) away = false
		},
		true,
	)
	win.addEventListener('keydown', () => (away = false), true)
}

/** Whether a tooltip on `trigger` may show now: the app's switch, its menu, and the window. */
export function tooltipAllowed(trigger?: Element | null): boolean {
	if (!tooltips.enabled || away) return false
	return !popupOpen(trigger)
}

/** Whether `trigger`'s own popup (a menu, a list, a popover) is open. */
function popupOpen(trigger: Element | null | undefined): boolean {
	if (trigger?.getAttribute('aria-expanded') !== 'true') return false
	const popup = trigger.getAttribute('aria-haspopup')
	return (!!popup && popup !== 'false') || trigger.getAttribute('role') === 'combobox'
}

/** For tests: back to a window never left. */
export function resetTooltipWindow(): void {
	away = false
	leftAt = last = null
}
