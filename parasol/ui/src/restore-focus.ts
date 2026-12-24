// Focus goes back where it came from, and never to <body> (audit pattern 4).
//
// When the focused thing closes or unmounts (a dialog, a popover, an inline editor, a deleted
// row), the browser drops focus on <body> and a keyboard user starts again from the top of the
// page. Three small tools put it back:
//
// - `rememberFocus()`: call before opening something; it returns `restore({ fallback })`.
//
//     const restore = rememberFocus()
//     openThing()
//     …later: restore({ fallback: headerButton })
//
// - `restoreFocusOnClose()`: an attachment for an overlay's root. It records the focused element
//   when it mounts and, when it is destroyed, puts focus back if it was inside the overlay or has
//   already fallen to <body>. (Mount it on an element that appears before focus moves inside; if
//   the overlay moves focus first, pass `opener`.)
//
//     <div {@attach restoreFocusOnClose({ fallback: () => triggerEl })}>…</div>
//
// - `focusAfterRemoval(list, index, fallback)`: after deleting item `index` from a list, focus the
//   item now at that index (the next one; the last when the last was deleted), or the fallback
//   (the add field) when the list is empty. Call it after the DOM has
//   updated (`await tick()`).
//
// `focusVisible: false` puts focus back without a ring (a pointer closed it); leave it unset after
// a keyboard close so the ring shows. Order of attempts: the remembered element, the fallback,
// then the first tabbable element of the document, so focus is never left on <body>.
import type { Attachment } from 'svelte/attachments'

export type FocusReturnOptions = {
	/** Focus here when the remembered element is gone or hidden. */
	fallback?: HTMLElement | null | (() => HTMLElement | null | undefined)
	/** `false` suppresses the focus ring (a pointer closed it). Unset: the browser decides. */
	focusVisible?: boolean
	/** Scroll the target into view (default false: the page stays where it is). */
	scroll?: boolean
}

const TABBABLE =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** The focused element of `root`, looking through open shadow roots. */
export function deepActiveElement(root: Document | ShadowRoot = document): Element | null {
	let active = root.activeElement
	while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
	return active
}

function isUsable(el: Element | null | undefined): el is HTMLElement {
	if (!(el instanceof HTMLElement) || !el.isConnected) return false
	if (el.closest('[inert], [hidden]')) return false
	if ((el as HTMLButtonElement).disabled) return false
	// Not in jsdom: elsewhere this catches display:none and visibility:hidden ancestors.
	if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true })) return false
	return true
}

/** Focus `el` and report whether it took. `restored`: code is putting focus back (see `focusFromKeyboard`). */
function tryFocus(el: Element | null | undefined, { focusVisible, scroll }: FocusReturnOptions, restored = true): boolean {
	if (!isUsable(el)) return false
	const options: FocusOptions & { focusVisible?: boolean } = { preventScroll: !scroll }
	if (focusVisible !== undefined) options.focusVisible = focusVisible
	if (restored) restoreFocusTo(el, options)
	else el.focus(options)
	return deepActiveElement(el.ownerDocument) === el || el.getRootNode() instanceof ShadowRoot
}

// Who moved focus. A tooltip opens on keyboard focus, but `:focus-visible` alone can't
// tell the user's Tab from code putting focus back after a keyboard close: the browser marks both,
// so Esc on the command palette left its sidebar button's tooltip open. Focus counts as the
// user's when the last key pressed moves focus (Tab, the arrows, Home/End, Page Up/Down, F6) and
// no code is restoring it; Esc, Enter, a shortcut or a click before it means code moved it.
const MOVE_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'F6'])
const MODIFIERS = new Set(['Shift', 'Meta', 'Control', 'Alt', 'CapsLock'])
const watched = new WeakSet<Document>()
let lastKeyMoves = false
let restoring: Element | null = null

/** Starts noting the keys that move focus (once per document; shellTooltip calls it). */
export function watchFocusKeys(doc: Document = document): void {
	if (watched.has(doc)) return
	watched.add(doc)
	doc.addEventListener('keydown', (event) => {
		if (!MODIFIERS.has(event.key)) lastKeyMoves = MOVE_KEYS.has(event.key)
	}, true)
	doc.addEventListener('pointerdown', () => (lastKeyMoves = false), true)
}

/** Puts focus on `el` as a restore: a tooltip on it doesn't open for this focus. */
export function restoreFocusTo(el: HTMLElement, options?: FocusOptions & { focusVisible?: boolean }): void {
	const was = restoring
	restoring = el
	try {
		el.focus(options)
	} finally {
		restoring = was
	}
}

/**
 * Whether `el`, which has just taken focus, got it from the user's keyboard: it shows the focus
 * ring and the last key moves focus, and code isn't restoring it. What opens a tooltip on focus.
 */
export function focusFromKeyboard(el: Element): boolean {
	if (restoring === el || !lastKeyMoves) return false
	try {
		return el.matches(':focus-visible')
	} catch {
		return el.ownerDocument.activeElement === el
	}
}

function resolve(fallback: FocusReturnOptions['fallback']): HTMLElement | null {
	const el = typeof fallback === 'function' ? fallback() : fallback
	return el ?? null
}

/** Whether focus is lost: on <body>, on the root element, or on nothing. */
function isLost(doc: Document): boolean {
	const active = doc.activeElement
	return !active || active === doc.body || active === doc.documentElement
}

/**
 * Focus `target`, else `fallback`, else the first tabbable element of the document. Returns
 * whether anything took focus.
 */
export function focusWithFallback(target: HTMLElement | null | undefined, options: FocusReturnOptions = {}): boolean {
	if (tryFocus(target, options)) return true
	if (tryFocus(resolve(options.fallback), options)) return true
	const doc = (target ?? resolve(options.fallback))?.ownerDocument ?? document
	const first = [...doc.querySelectorAll<HTMLElement>(TABBABLE)].find(isUsable)
	return tryFocus(first, options)
}

/**
 * Remember the focused element now. The returned `restore` puts focus back on it (or the
 * fallback) and returns whether focus landed somewhere.
 */
export function rememberFocus(doc: Document = document): (options?: FocusReturnOptions) => boolean {
	const remembered = deepActiveElement(doc)
	const target = remembered instanceof HTMLElement && remembered !== doc.body ? remembered : null
	return (options = {}) => focusWithFallback(target, options)
}

/**
 * Attachment for an overlay's root element: on destroy, focus goes back to what had it when the
 * overlay mounted, if focus was inside the overlay or has fallen to <body>. Focus that has
 * moved somewhere else on purpose (the user clicked another field) is left alone.
 */
export function restoreFocusOnClose(
	options: FocusReturnOptions & { opener?: HTMLElement | null | (() => HTMLElement | null | undefined) } = {},
): Attachment<HTMLElement> {
	return (node) => {
		const doc = node.ownerDocument
		const before = deepActiveElement(doc)
		const recorded = before instanceof HTMLElement && !node.contains(before) && before !== doc.body ? before : null
		return () => {
			// A frame that no longer has the window's focus (the popup was closed, the page took
			// it) must not pull focus back in.
			const win = doc.defaultView
			if (win && win !== win.top && !doc.hasFocus()) return
			const active = deepActiveElement(doc)
			if (!(isLost(doc) || (active && node.contains(active)))) return
			const opener = typeof options.opener === 'function' ? options.opener() : options.opener
			focusWithFallback(opener ?? recorded, options)
		}
	}
}

/**
 * After removing the item at `index` from a list, focus the item now at that index (the last one
 * when the last was removed), or the fallback when the list is now empty. `items` are the
 * remaining focusable elements, or a function returning them (read after the DOM has updated).
 */
export function focusAfterRemoval(
	items: ArrayLike<HTMLElement | null | undefined> | (() => ArrayLike<HTMLElement | null | undefined>),
	index: number,
	fallback?: FocusReturnOptions['fallback'],
	options: Omit<FocusReturnOptions, 'fallback'> = {},
): boolean {
	const list = typeof items === 'function' ? items() : items
	const target = list.length ? list[Math.max(0, Math.min(index, list.length - 1))] : null
	return focusWithFallback(target, { ...options, fallback })
}

/**
 * Focus the next (or, with `back`, the previous) tabbable element after `from` in the document,
 * as Tab would from there, skipping anything inside `skip` (the popup that is closing, which is
 * portalled to the end of the page). Used when Tab closes a popup: focus moves on from its
 * trigger instead of going back to it. Returns whether anything took focus.
 */
export function focusBeside(from: HTMLElement, back = false, skip?: HTMLElement | null): boolean {
	const doc = from.ownerDocument
	const all = [...doc.querySelectorAll<HTMLElement>(TABBABLE)].filter((el) => el === from || (isUsable(el) && !skip?.contains(el)))
	const at = all.indexOf(from)
	if (at < 0) return false
	const target = all[at + (back ? -1 : 1)]
	return target ? tryFocus(target, { focusVisible: true }, false) : false
}

/**
 * Move focus `steps` tabbable elements on from the focused one inside `within` (back when
 * negative), wrapping as Tab does in a trapped popup. For Tabs pressed before the popup was there
 * to take them. Returns whether anything took focus.
 */
export function stepFocus(within: HTMLElement, steps: number): boolean {
	const all = [...within.querySelectorAll<HTMLElement>(TABBABLE)].filter(isUsable)
	if (!all.length) return false
	const at = all.indexOf(deepActiveElement(within.ownerDocument) as HTMLElement)
	const from = at < 0 ? (steps > 0 ? -1 : 0) : at
	const to = (((from + steps) % all.length) + all.length) % all.length
	return tryFocus(all[to], { focusVisible: true }, false)
}

/**
 * The nearest element around `el` that takes focus (a page, a dialog): a `fallback` for a popover
 * whose opener goes away with what it picks (Add cover, Add icon), so focus stays in the page whose
 * keys (⌘Z) should have it, not the document's first link.
 */
export const focusableAround = (el: Element | null | undefined): HTMLElement | null => el?.parentElement?.closest<HTMLElement>('[tabindex]') ?? null

/**
 * Keeps every scroller around `el` where it is until the current task ends. Bits UI hands focus back
 * to a menu's trigger without `preventScroll`, and Chrome scrolls a sticky trigger (a table's header)
 * "into view" by several rows; call this just before that focus.
 */
export function holdScrollAround(el: Element | null | undefined): void {
	const held: [Element, number, number][] = [];
	for (let n = el?.parentElement; n; n = n.parentElement) {
		if (n.scrollHeight > n.clientHeight || n.scrollWidth > n.clientWidth) held.push([n, n.scrollTop, n.scrollLeft]);
	}
	if (!held.length) return;
	queueMicrotask(() => {
		for (const [n, top, left] of held) {
			if (n.scrollTop !== top) n.scrollTop = top;
			if (n.scrollLeft !== left) n.scrollLeft = left;
		}
	});
}
