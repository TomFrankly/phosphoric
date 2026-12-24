/**
 * Parasol UI: the one keyboard behaviour every dialog shares (design rule 18). The kit Dialog's
 * Content (both placements) runs `dialogKeys()` on its element, and the footer's
 * Dialog.Cancel / Dialog.Action mark the buttons it drives:
 *
 * - Opens with focus inside, on the safest useful control: a field that already took focus,
 *   else the first text field (a form), else Cancel when the primary is destructive and can't
 *   be undone, else the primary, else Bits UI's first tabbable.
 * - Esc closes the top dialog only: Bits UI's escape layer, untouched here.
 * - ↵ presses the primary when focus isn't in a multi-line field or on another button (↵ on a
 *   focused button presses that button), unless the primary is destructive and can't be undone.
 * - ⌘↵ (Ctrl+↵ elsewhere) presses the primary from anywhere in the dialog. For a destructive
 *   primary that can't be undone it is the only key that does.
 * - ← / → move focus between the footer's buttons. Tab / ⇧Tab cycle inside (Bits UI's trap).
 *
 * The decision is pure (`dialogKeyAction`, unit tested in dialog-keys.test.ts); the attachment
 * reads the DOM around it.
 */
import { waitsForTap } from '../../search-focus'

/** How the primary button confirms: ↵, or ⌘↵ only (destructive and can't be undone). */
export type DialogConfirmKey = 'enter' | 'mod-enter'

/** Which footer button a Dialog.Cancel / Dialog.Action is. */
export type DialogKeyRole = 'cancel' | 'primary'

/** What has focus when a key goes down in the dialog. */
export type DialogFocus =
	| 'button' // a button (footer or not), a link, a checkbox: ↵ / Space press it
	| 'multiline' // a textarea or a contenteditable: ↵ types a line
	| 'field' // a one-line input or a select
	| 'other' // the dialog itself, text, nothing in particular

export type DialogKeyContext = {
	focus: DialogFocus
	/** Index of the focused footer button, or -1 when focus isn't on one. */
	footerIndex: number
	footerCount: number
	/** The primary's confirm key, or null when the dialog has no (enabled) primary. */
	confirmKey: DialogConfirmKey | null
	/** ⌘ is the platform's command key (Mac); Ctrl elsewhere. Either is accepted. */
	mac?: boolean
}

export type DialogKeyAction =
	| { type: 'none' }
	| { type: 'confirm' }
	| { type: 'focus-footer'; index: number }

type KeyLike = Pick<
	KeyboardEvent,
	'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'isComposing'
> & { keyCode?: number; defaultPrevented?: boolean }

const NONE: DialogKeyAction = { type: 'none' }

/** What a key does in a dialog. Pure. */
export function dialogKeyAction(event: KeyLike, ctx: DialogKeyContext): DialogKeyAction {
	// IME composition keys are the IME's; a key a control already handled is that control's.
	if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) return NONE

	if (event.key === 'Enter') {
		if (event.altKey || event.shiftKey) return NONE
		const mod = event.metaKey || event.ctrlKey
		if (mod) return ctx.confirmKey ? { type: 'confirm' } : NONE
		// Plain ↵: a focused button presses itself (the browser does it); a multi-line field
		// types a line.
		if (ctx.focus === 'button' || ctx.focus === 'multiline') return NONE
		return ctx.confirmKey === 'enter' ? { type: 'confirm' } : NONE
	}

	if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
		if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return NONE
		if (ctx.footerIndex < 0 || ctx.footerCount < 2) return NONE
		const step = event.key === 'ArrowRight' ? 1 : -1
		const index = (ctx.footerIndex + step + ctx.footerCount) % ctx.footerCount
		return { type: 'focus-footer', index }
	}

	return NONE
}

/** The chip a primary shows for its confirm key: ↵, or ⌘ ↵ (Ctrl ↵ off a Mac). */
export function confirmKeyCaps(key: DialogConfirmKey, mac: boolean): string[] {
	if (key === 'enter') return ['↵']
	return mac ? ['⌘', '↵'] : ['Ctrl', '↵']
}

/** The confirm key for a primary: ⌘↵ only for a destructive action that can't be undone. */
export function confirmKeyFor(opts: { destructive?: boolean; undoable?: boolean }): DialogConfirmKey {
	return opts.destructive && !opts.undoable ? 'mod-enter' : 'enter'
}

// ---------------------------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------------------------

const ROLE_ATTR = 'data-dialog-key'
const CONFIRM_ATTR = 'data-dialog-confirm'

const FIELD_SELECTOR =
	'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=file]), textarea, [contenteditable=""], [contenteditable="true"]'

function enabled(el: Element | null): el is HTMLElement {
	return (
		el instanceof HTMLElement &&
		!el.hasAttribute('disabled') &&
		el.getAttribute('aria-disabled') !== 'true' &&
		el.isConnected
	)
}

/** The focused element's kind, for dialogKeyAction. */
export function focusKind(el: Element | null): DialogFocus {
	if (!(el instanceof HTMLElement)) return 'other'
	if (el.isContentEditable || el instanceof HTMLTextAreaElement) return 'multiline'
	if (el instanceof HTMLInputElement) {
		const type = el.type
		if (['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(type))
			return 'button'
		return 'field'
	}
	if (el instanceof HTMLSelectElement) return 'field'
	if (el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement) return 'button'
	const role = el.getAttribute('role')
	if (role && ['button', 'checkbox', 'switch', 'radio', 'option', 'menuitem', 'tab', 'combobox'].includes(role))
		return 'button'
	return 'other'
}

/** The dialog's footer buttons, in order: the footer of `root` that isn't in a nested dialog. */
export function footerButtons(root: HTMLElement): HTMLElement[] {
	const own = (el: Element) => {
		const content = el.closest('[data-slot="dialog-content"]')
		return !content || content === root || !root.contains(content)
	}
	const footers = [...root.querySelectorAll<HTMLElement>('[data-slot="dialog-footer"]')].filter(own)
	const footer = footers[footers.length - 1]
	if (!footer) return []
	return [...footer.querySelectorAll<HTMLElement>('button, [role=button], a[href]')].filter(
		(el) => enabled(el) && !el.closest('[hidden]'),
	)
}

/** The dialog's primary button (a Dialog.Action), when it is enabled. */
export function primaryOf(root: HTMLElement): HTMLElement | null {
	const all = root.querySelectorAll<HTMLElement>(`[${ROLE_ATTR}="primary"]`)
	const el = all[all.length - 1] ?? null
	return enabled(el) ? el : null
}

export function cancelOf(root: HTMLElement): HTMLElement | null {
	const el = root.querySelector<HTMLElement>(`[${ROLE_ATTR}="cancel"]`)
	return enabled(el) ? el : null
}

function confirmKeyOf(el: HTMLElement | null): DialogConfirmKey | null {
	if (!el) return null
	return el.getAttribute(CONFIRM_ATTR) === 'mod-enter' ? 'mod-enter' : 'enter'
}

/** Where focus goes when the dialog opens (rule 18), or null for Bits UI's default. */
export function initialFocusTarget(root: HTMLElement): HTMLElement | null {
	const field = [...root.querySelectorAll<HTMLElement>(FIELD_SELECTOR)].find(
		(el) => enabled(el) && !(el as HTMLInputElement).readOnly && el.getClientRects().length > 0,
	)
	if (field) return field
	const primary = primaryOf(root)
	if (primary && confirmKeyOf(primary) === 'mod-enter') return cancelOf(root) ?? null
	if (primary) return primary
	const marked = root.querySelector<HTMLElement>('[data-dialog-autofocus]')
	if (enabled(marked)) return marked
	// No primary (an info modal): the first control in the body, else any but the title bar's.
	const tabbables = [...root.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)].filter(
		(el) => enabled(el) && el.tabIndex >= 0 && el.getClientRects().length > 0,
	)
	return (
		tabbables.find((el) => el.closest('[data-slot="dialog-body"]')) ??
		tabbables.find((el) => !el.closest('[data-slot="dialog-header"]')) ??
		tabbables[0] ??
		null
	)
}

/** Selects a field's text; inputs without a text selection (number, date…) throw or ignore it. */
function selectText(input: HTMLInputElement) {
	try {
		input.select()
	} catch {
		// not a text field
	}
}

const TABBABLE_SELECTOR =
	'button, [href], input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable=""], [contenteditable="true"]'

/**
 * Focus the safest useful control once the dialog has rendered. Call from onOpenAutoFocus
 * after preventing Bits UI's default; leaves focus alone if something inside already took it
 * (a TextInput with focusOnMount). A one-line field that opens with text in it (a Rename
 * dialog's name) opens with all of it selected, as in Finder and Notion, so typing replaces it.
 * On a touch screen a search doesn't take the caret (search-focus.ts): `fallback` runs instead.
 */
export function focusInitial(root: HTMLElement | null, fallback?: () => void) {
	requestAnimationFrame(() => {
		if (!root?.isConnected) return
		const active = root.ownerDocument.activeElement
		if (active && active !== root && root.contains(active)) return
		const target = initialFocusTarget(root)
		if (target && !waitsForTap(target)) {
			target.focus({ preventScroll: true })
			if (target instanceof HTMLInputElement && target.value) selectText(target)
		} else fallback?.()
	})
}

/** Handle one keydown inside the dialog `root`. Returns true when the dialog took the key. */
export function handleDialogKey(event: KeyboardEvent, root: HTMLElement, mac: boolean): boolean {
	const active = root.ownerDocument.activeElement
	// A key inside a nested layer (a menu or popover opened from the dialog) isn't the dialog's.
	if (active && !root.contains(active) && active !== root.ownerDocument.body) return false
	const buttons = footerButtons(root)
	const primary = primaryOf(root)
	const action = dialogKeyAction(event, {
		focus: focusKind(active),
		footerIndex: active instanceof HTMLElement ? buttons.indexOf(active) : -1,
		footerCount: buttons.length,
		confirmKey: confirmKeyOf(primary),
		mac,
	})
	if (action.type === 'none') return false
	event.preventDefault()
	event.stopPropagation()
	if (action.type === 'confirm') primary?.click()
	else buttons[action.index]?.focus()
	return true
}

/**
 * Keys a dialog body may let reach the dialog: a body that keeps its keys from the app's
 * hotkeys (stopPropagation) calls this first and lets these through.
 */
export function isDialogKey(event: KeyboardEvent): boolean {
	return ['Escape', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight'].includes(event.key)
}

/** A body's onkeydown that keeps every other key away from the app's hotkeys. */
export function keepKeysInDialog(event: KeyboardEvent) {
	if (!isDialogKey(event)) event.stopPropagation()
}

/**
 * The dialog's key handling, as an attachment on Dialog.Content's element. `mac` reads the
 * platform once per key (the popup's OS can arrive late).
 */
export function dialogKeys(mac: () => boolean) {
	return (node: HTMLElement) => {
		const onkeydown = (event: KeyboardEvent) => handleDialogKey(event, node, mac())
		node.addEventListener('keydown', onkeydown)
		return () => node.removeEventListener('keydown', onkeydown)
	}
}

/**
 * Keep a footer on one row (rule 18): with every chip shown it overflows, hide Cancel's esc
 * chip; still overflowing, hide every chip; still overflowing, let it wrap. Sets
 * data-dialog-chips="all" | "primary" | "none" | "wrap" on the footer.
 */
export function fitFooterChips(footer: HTMLElement) {
	// justify-end pushes an overflowing row past the start edge, where scrollWidth can't see it,
	// so also check the first button against the footer's left edge.
	const overflows = () => {
		if (footer.scrollWidth > footer.clientWidth + 0.5) return true
		const left = footer.getBoundingClientRect().left
		const first = footer.querySelector<HTMLElement>(':scope > *')
		return !!first && first.getBoundingClientRect().left < left - 0.5
	}
	for (const step of ['all', 'primary', 'none'] as const) {
		footer.dataset.dialogChips = step
		if (!overflows()) return
	}
	footer.dataset.dialogChips = 'wrap'
}

/** fitFooterChips on mount and whenever the footer or its buttons change size. */
export function footerChipFit() {
	return (node: HTMLElement) => {
		let frame = 0
		const run = () => {
			cancelAnimationFrame(frame)
			frame = requestAnimationFrame(() => fitFooterChips(node))
		}
		fitFooterChips(node)
		const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(run)
		ro?.observe(node)
		const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(run)
		mo?.observe(node, { childList: true, subtree: true, characterData: true })
		return () => {
			cancelAnimationFrame(frame)
			ro?.disconnect()
			mo?.disconnect()
		}
	}
}
