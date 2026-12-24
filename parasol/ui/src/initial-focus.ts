// Initial focus on entry (design rule 32): arriving on a screen puts focus in its main control,
// quietly.
//
// Chrome draws :focus-visible on a programmatic focus that follows a keyboard event, so a screen
// opened with Enter (a launcher result, a search hit) would flash the ring on its first row before
// the user has asked for anything. `focusOnEntry(el)` focuses `el` and marks it
// `data-quiet-focus`, which hides the ring and a menu row's keyboard fill (styles/app.css; a row
// style that fills on :focus-visible adds :not([data-quiet-focus])). Keys work at once: ↑ ↓ reach the list because focus
// is in it.
//
// The mark comes off at the first sign the user is working the screen:
//
// - the next keydown that isn't a lone modifier (cleared after the key's handlers have run, so
//   the row cursor can still see the mark and turn that first arrow into "show the cursor here"
//   instead of a move: `takeQuietFocus(el)`);
// - a pointer press anywhere in the document;
// - focus leaving the element (Tab, a click elsewhere).
//
// A list's own keys call `takeQuietFocus(el)` on the first arrow: true means it was quiet, so
// that arrow only shows where focus is instead of moving it. Roving groups need nothing more: the
// mark clears on the first key and the ring shows on the item the arrow moves to. SettingsDialog
// opens a page this way. Design rule 32. Unit tested in initial-focus.test.ts.
//
//   focusOnEntry(searchField)                  // a search screen: the caret is the cue
//   focusOnEntry(row, { quiet: true })         // a list screen: armed, no ring
//   {@attach initialFocus(() => node.querySelector('[data-kb-row]'))}
import type { Attachment } from 'svelte/attachments'

export const QUIET_FOCUS_ATTR = 'data-quiet-focus'

export type EntryFocusOptions = {
	/** Hide the ring and the keyboard fill until the user presses a key (default true). */
	quiet?: boolean
	/** Scroll the element into view (default false). */
	scroll?: boolean
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'FnLock', 'Hyper', 'Super', 'OS'])

/** Live listeners per quietly focused element, so a second call replaces the first. */
const cleanups = new WeakMap<HTMLElement, () => void>()

function deepActive(doc: Document): Element | null {
	let active = doc.activeElement
	while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
	return active
}

function usable(el: HTMLElement | null | undefined): el is HTMLElement {
	if (!el || !el.isConnected) return false
	if (el.closest('[inert], [hidden]')) return false
	if ((el as HTMLButtonElement).disabled) return false
	if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true })) return false
	return true
}

/** Whether `el` holds focus quietly (no ring yet). */
export function isQuietFocus(el: Element | null | undefined): boolean {
	return !!el?.hasAttribute(QUIET_FOCUS_ATTR)
}

/** Take the quiet mark off `el` (the ring may show from now on). */
export function clearQuietFocus(el: HTMLElement | null | undefined): void {
	if (!el) return
	el.removeAttribute(QUIET_FOCUS_ATTR)
	cleanups.get(el)?.()
	cleanups.delete(el)
}

/**
 * The first key on a quietly focused element: returns true (and clears the mark) when `el` was
 * quiet, so the caller can treat the key as "show where I am" rather than "move".
 */
export function takeQuietFocus(el: HTMLElement | null | undefined): boolean {
	if (!isQuietFocus(el)) return false
	clearQuietFocus(el)
	return true
}

function watch(el: HTMLElement): void {
	cleanups.get(el)?.()
	const doc = el.ownerDocument
	const win = doc.defaultView
	let timer: ReturnType<typeof setTimeout> | undefined
	const clear = () => clearQuietFocus(el)
	// Capture, so a handler that stops the key can't keep the mark on; cleared a task later, so
	// the key's own handlers (the row cursor) still see it.
	const onKeydown = (event: KeyboardEvent) => {
		if (MODIFIER_KEYS.has(event.key)) return
		clearTimeout(timer)
		timer = setTimeout(clear, 0)
	}
	const onBlur = () => clear()
	win?.addEventListener('keydown', onKeydown, true)
	doc.addEventListener('pointerdown', clear, true)
	el.addEventListener('blur', onBlur)
	cleanups.set(el, () => {
		clearTimeout(timer)
		win?.removeEventListener('keydown', onKeydown, true)
		doc.removeEventListener('pointerdown', clear, true)
		el.removeEventListener('blur', onBlur)
	})
}

/**
 * Focus `el` as a screen's entry point. Quiet by default: focus is there and keys work, but no
 * ring shows until the first key. Returns whether `el` took focus.
 */
export function focusOnEntry(el: HTMLElement | null | undefined, options: EntryFocusOptions = {}): boolean {
	const { quiet = true, scroll = false } = options
	if (!usable(el)) return false
	// A row (a div) needs to be focusable from code without becoming a Tab stop.
	if (el.tabIndex < 0 && !el.hasAttribute('tabindex') && !el.matches('a[href], button, input, select, textarea, [contenteditable]')) {
		el.setAttribute('tabindex', '-1')
	}
	if (quiet) {
		el.setAttribute(QUIET_FOCUS_ATTR, '')
		watch(el)
	} else clearQuietFocus(el)
	const focusOptions: FocusOptions & { focusVisible?: boolean } = { preventScroll: !scroll }
	if (quiet) focusOptions.focusVisible = false
	el.focus(focusOptions)
	const took = deepActive(el.ownerDocument) === el || el.getRootNode() instanceof ShadowRoot
	if (!took) clearQuietFocus(el)
	return took
}

/** Whether focus is lost (on <body> or nothing): the screen may take it. */
export function focusIsLost(doc: Document = document): boolean {
	const active = doc.activeElement
	return !active || active === doc.body || active === doc.documentElement
}

/** What a screen may take focus from on entry: the menu that opened it, its title. */
export const ENTRY_TAKE_FROM = '[data-parasol-menu], [data-parasol-context-menu], [data-entry-title]'

export type InitialFocusOptions = EntryFocusOptions & {
	/**
	 * Take focus only when it is lost, inside the node, or on something matching `takeFrom`
	 * (default true). A screen that mounts while the user is already typing somewhere else leaves
	 * them there.
	 */
	onlyIfLost?: boolean
	/** Places focus may be taken from: the menu that opened the screen, the screen's title. */
	takeFrom?: string
	/** Frames to wait for the target to render (default 20). */
	frames?: number
}

/**
 * Attachment: when the node mounts, focus its entry target (`target(node)`, or the node itself)
 * with `focusOnEntry`. Waits a few frames for a target that renders later (lazy rows).
 */
export function initialFocus(
	target?: (node: HTMLElement) => HTMLElement | null | undefined,
	options: InitialFocusOptions = {},
): Attachment<HTMLElement> {
	return (node) => {
		const { onlyIfLost = true, frames = 20, takeFrom = ENTRY_TAKE_FROM, ...entry } = options
		let left = frames
		let raf = 0
		let done = false
		const tryFocus = () => {
			if (done) return
			const doc = node.ownerDocument
			const active = deepActive(doc)
			if (onlyIfLost && !focusIsLost(doc) && !(active && (node.contains(active) || active.closest(takeFrom)))) {
				done = true
				return
			}
			const el = target ? target(node) : node
			if (el && focusOnEntry(el, entry)) {
				done = true
				return
			}
			if (left-- > 0) raf = requestAnimationFrame(tryFocus)
		}
		raf = requestAnimationFrame(tryFocus)
		return () => {
			done = true
			cancelAnimationFrame(raf)
		}
	}
}
