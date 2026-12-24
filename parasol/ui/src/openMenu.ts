/**
 * "A menu is open": a kit DropdownMenu (and the app's context menu, which is one), a kit
 * Select, the combobox or another `[data-parasol-menu]` list that Bits UI marks
 * data-state="open". While one is open, what is behind it shows no hover and no tooltips:
 * the hover part is CSS in src/styles/twglobal.css (pointer-events, keyed on
 * MENU_OPEN_ATTR, which blockBehindMenu keeps), the tooltip part is the host's own tooltip layer.
 */
export const OPEN_MENU_SELECTOR = "[data-parasol-menu][data-state='open']"

/** An open menu in this document, if there is one. */
export function openMenu(doc: Document | undefined = globalThis.document): Element | null {
	return doc?.querySelector(OPEN_MENU_SELECTOR) ?? null
}

/** `element` is in a menu (open, or still closing). */
export function inMenu(element: Element | null | undefined): boolean {
	return !!element?.closest('[data-parasol-menu]')
}

/** A menu is open and `element` isn't in it (a menu's own items keep their tooltips). */
export function behindOpenMenu(
	element: Element | null | undefined,
	doc: Document | undefined = globalThis.document,
): boolean {
	return !!openMenu(doc) && !inMenu(element)
}

/** On `<html>` while a menu that blocks the page behind it is open (twglobal.css). */
export const MENU_OPEN_ATTR = 'data-parasol-menu-open'

/** The combobox's anchor is often the field being typed in; the context menu has its own scrim. */
const BLOCKS_PAGE = `${OPEN_MENU_SELECTOR}:not([data-slot='combobox-content'], [data-parasol-context-menu])`
const blockingMenus = new WeakMap<Document, Set<Element>>()

/**
 * Attachment for a menu's list: keeps MENU_OPEN_ATTR on `<html>` while this list is open.
 * A root class instead of `:root:has(open menu)`, which made Chrome recheck the whole page's
 * styles on every change anywhere in it.
 */
export function blockBehindMenu(element: Element): () => void {
	const doc = element.ownerDocument
	let open = blockingMenus.get(doc)
	if (!open) blockingMenus.set(doc, (open = new Set()))
	const menus = open
	const sync = () => doc.documentElement.toggleAttribute(MENU_OPEN_ATTR, menus.size > 0)
	const update = () => {
		if (element.matches(BLOCKS_PAGE)) menus.add(element)
		else menus.delete(element)
		sync()
	}
	update()
	const observer = new MutationObserver(update)
	observer.observe(element, { attributes: true, attributeFilter: ['data-state'] })
	return () => {
		observer.disconnect()
		menus.delete(element)
		sync()
	}
}

/**
 * How long after it is drawn a menu, list or popover still takes a click with no press as the opening
 * tap's (ms). A browser sends that click right after the release, or up to about 350 ms later where it
 * waits to see a double tap (a page a phone can zoom).
 */
const TAP_CLICK_MS = 400

/**
 * Attachment for anything that opens on a tap: the click a browser sends after that tap does nothing
 * in it. What opens as the finger lifts, over its own button or up from the bottom of a phone's
 * screen, is what that click lands on. Only for the first TAP_CLICK_MS: assistive tech and automation
 * can click with no pointer events, and those clicks run after it. A key's click and one from code
 * (`detail` 0) always run, as does one whose press began in it.
 */
export function onlyOwnClicks(element: HTMLElement): () => void {
	let pressed = false
	// On the clock of the events' own times, which say when the input came, however late a busy page hears it.
	const drawn = new Event('drawn').timeStamp
	const down = () => (pressed = true)
	const click = (event: MouseEvent) => {
		if (pressed || event.detail === 0 || event.timeStamp - drawn > TAP_CLICK_MS) return
		event.preventDefault()
		event.stopPropagation()
	}
	element.addEventListener('pointerdown', down, true)
	element.addEventListener('click', click, true)
	return () => {
		element.removeEventListener('pointerdown', down, true)
		element.removeEventListener('click', click, true)
	}
}

/**
 * Attachment for a menu's list: a release over an item runs it only when the press began in the
 * list. The press that opened the menu (a grip or a trigger held, then let go over a row, or a
 * drag that ends there) never runs one; a later click does (a release once ran Duplicate by accident).
 * Nor does that press's click (`onlyOwnClicks`).
 * Bits UI runs an item on a release it didn't see pressed unless that pointerup's default is
 * prevented, so the list prevents it, in the capture phase, before the item hears it.
 */
export function onlyOwnPresses(element: HTMLElement): () => void {
	let pressed = false
	const down = () => (pressed = true)
	const up = (event: PointerEvent) => {
		if (!pressed) event.preventDefault()
	}
	element.addEventListener('pointerdown', down, true)
	element.addEventListener('pointerup', up, true)
	const clicks = onlyOwnClicks(element)
	return () => {
		element.removeEventListener('pointerdown', down, true)
		element.removeEventListener('pointerup', up, true)
		clicks()
	}
}
