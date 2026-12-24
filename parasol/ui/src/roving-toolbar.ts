/**
 * A toolbar is one Tab stop (design rule 30, flourish 115): ← → move between its buttons, Home and
 * End go to the ends, and Tab leaves. Tabbing back in lands on the button last used, not the first.
 *
 *   <div role="toolbar" aria-label="View" {@attach rovingToolbar()}>…buttons…</div>
 *
 * Only the bar's own buttons rove. What has keys of its own keeps its own Tab stop and its arrows:
 * a text field (the arrows move the caret), and a group inside the bar that roves itself (a
 * SegmentedControl's radios, tabs, a nested toolbar, a menu, a list), or anything marked
 * `data-roving-skip`. A disabled, hidden or inert button is passed over. Buttons that come and go
 * (a field that opens from its magnifier, a count that appears) are picked up as they change.
 * Pure DOM: unit tested in roving-toolbar.test.ts.
 */
import type { Attachment } from 'svelte/attachments'

export type RovingToolbarOptions = {
	/** What counts as one of the bar's buttons. */
	itemSelector?: string
	/** ← → (horizontal, the default) or ↑ ↓ (vertical). */
	orientation?: 'horizontal' | 'vertical'
	/** Past the last button the arrows go round to the first (default true). */
	loop?: boolean
}

const ITEMS = 'button, [role="button"], a[href], [role="combobox"]:not(input)'
/** Groups inside the bar that have arrow keys of their own. */
const OWN_KEYS = '[role="tablist"], [role="radiogroup"], [role="toolbar"], [role="menu"], [role="menubar"], [role="listbox"], [role="grid"], [role="tree"], [data-roving-skip]'
const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'

function usable(el: HTMLElement): boolean {
	if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return false
	if (el.closest('[hidden], [inert]')) return false
	// Display none or visibility hidden (a folded-away set of tools). jsdom has no layout, so it is only asked where it can answer.
	if (typeof el.checkVisibility === 'function' && el.isConnected && !el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })) return false
	return true
}

/** The bar's own buttons, in order. */
export function toolbarItems(bar: HTMLElement, selector = ITEMS): HTMLElement[] {
	return [...bar.querySelectorAll<HTMLElement>(selector)].filter((el) => {
		if (el.matches(FIELD) || !usable(el)) return false
		const group = el.parentElement?.closest<HTMLElement>(OWN_KEYS)
		return !group || group === bar || !bar.contains(group)
	})
}

export function rovingToolbar(options: RovingToolbarOptions = {}): Attachment<HTMLElement> {
	const { itemSelector = ITEMS, orientation = 'horizontal', loop = true } = options
	const [back, next] = orientation === 'horizontal' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
	return (bar) => {
		/** The button that holds the bar's Tab stop: the last one used. */
		let current: HTMLElement | null = null
		/** What each button's tabindex was before the bar took it, to put back. */
		const was = new Map<HTMLElement, string | null>()

		function sync() {
			const items = toolbarItems(bar, itemSelector)
			if (!current || !items.includes(current)) current = items.find((el) => el === document.activeElement) ?? items[0] ?? null
			for (const el of items) {
				if (!was.has(el)) was.set(el, el.getAttribute('tabindex'))
				const want = el === current ? '0' : '-1'
				if (el.getAttribute('tabindex') !== want) el.setAttribute('tabindex', want)
			}
			// A button that stopped being one of the bar's (it became disabled, moved into a group) gets its own back.
			for (const [el, value] of was) {
				if (items.includes(el)) continue
				was.delete(el)
				if (value === null) el.removeAttribute('tabindex')
				else el.setAttribute('tabindex', value)
			}
		}

		let queued = false
		const later = () => {
			if (queued) return
			queued = true
			queueMicrotask(() => {
				queued = false
				sync()
			})
		}

		function onfocusin(e: FocusEvent) {
			const el = e.target as HTMLElement
			if (!toolbarItems(bar, itemSelector).includes(el)) return
			current = el
			sync()
		}

		function onkeydown(e: KeyboardEvent) {
			if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return
			if (![back, next, 'Home', 'End'].includes(e.key)) return
			const items = toolbarItems(bar, itemSelector)
			const at = items.indexOf(e.target as HTMLElement)
			if (at === -1) return
			let to = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : at + (e.key === next ? 1 : -1)
			if (to < 0 || to >= items.length) {
				if (!loop) return
				to = (to + items.length) % items.length
			}
			e.preventDefault()
			current = items[to]
			sync()
			current.focus()
		}

		sync()
		bar.addEventListener('focusin', onfocusin)
		bar.addEventListener('keydown', onkeydown)
		const watch = new MutationObserver(later)
		watch.observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'inert', 'class', 'role'] })
		return () => {
			watch.disconnect()
			bar.removeEventListener('focusin', onfocusin)
			bar.removeEventListener('keydown', onkeydown)
			for (const [el, value] of was) {
				if (value === null) el.removeAttribute('tabindex')
				else el.setAttribute('tabindex', value)
			}
		}
	}
}
