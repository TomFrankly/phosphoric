/**
 * Which field a part that opens may put the caret in. With a mouse, a picker's search takes it, so
 * typing filters at once. Under a finger a caret raises the keyboard, which covers half of what was
 * just opened to be looked at: the search waits there for a tap, and the part itself takes focus. A
 * field that isn't a search (a name to type in a dialog) still takes the caret: typing is why it opened.
 */

/** The main pointer is a finger: a phone or a tablet, whatever its width. */
const touchScreen = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

const SEARCH = 'input[type="search"], input[role="searchbox"], input[role="combobox"], [role="search"] input'
const TABBABLE =
	'button:not(:disabled), a[href], input:not(:disabled, [type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex], [contenteditable=""], [contenteditable="true"]'

/** `el` is a search field, on a touch screen: opening something shouldn't put the caret in it. */
export const waitsForTap = (el: Element | null | undefined) => !!el?.matches(SEARCH) && touchScreen()

/** As `box` opens on a touch screen: focuses the box itself when what would take focus first is a search. Returns whether it did. */
export function focusPastSearch(box: HTMLElement | null | undefined): boolean {
	if (!box || !touchScreen() || box.contains(document.activeElement)) return false
	const first = [...box.querySelectorAll<HTMLElement>(TABBABLE)].find((el) => el.tabIndex >= 0 && !el.closest('[inert], [hidden]'))
	if (!waitsForTap(first)) return false
	if (!box.hasAttribute('tabindex')) box.tabIndex = -1
	box.focus({ preventScroll: true })
	return true
}
