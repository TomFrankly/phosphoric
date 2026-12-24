/**
 * Keyboard use of a column of SettingRows:
 * the keys move between the settings themselves, not between the controls in them.
 *
 * Put `settingRows()` on the element that holds a page's rows (SettingsDialog's page, ThemePicker's
 * Look page). Each SettingRow is focusable (tabindex -1) and lights up when the keyboard is on it.
 *
 * - On a row: ↑ ↓ go to the row above or below (wrapping), Home and End to the first and last.
 *   ↵ or Space works its control: a dropdown opens on its chosen option, a switch flips, a button
 *   is pressed, a field or slider takes focus. When a dropdown or popover closes, focus is back on
 *   the row. Typing letters jumps to the row whose name starts with them.
 * - ← leaves the rows when the host says where to (`onleave`: SettingsDialog's list of pages,
 *   ThemePicker's themes).
 * - In a control entered with the keyboard (↵, Tab): Esc goes back to its row; ↑ ↓ move rows,
 *   unless the control uses them itself (a field, a slider, radio buttons, anything open). In a
 *   control the pointer put focus in (a Select clicked and chosen from), Esc is the host's: it
 *   closes the Settings dialog at once, with no row lit in between.
 * - Tab still walks the controls in order, as everywhere.
 */
import type { Attachment } from 'svelte/attachments'
import { revealRow } from '../list-fade'
import { focusOnEntry } from '../initial-focus'

export const SETTING_ROW = '.parasol-setting'
const CONTROL = ':scope > .parasol-setting-control :is(button, [role="combobox"], [role="switch"], [role="checkbox"], [role="slider"], a[href], input, textarea, select, [tabindex="0"]):not(:disabled, [aria-disabled="true"])'
const OWN_ARROWS =
	'input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable=""], [contenteditable="true"], [role="slider"], [role="spinbutton"], [role="radio"], [role="radiogroup"], [role="tab"], [role="tablist"], [role="listbox"], [role="menu"], [role="grid"]'
const TYPEAHEAD_MS = 500

export type SettingRowsOptions = {
	/** ← on a row: leave the rows (focus the list of pages, go back). True when it did. */
	onleave?: () => boolean
}

const controlOf = (row: Element) => row.querySelector<HTMLElement>(CONTROL)
const labelOf = (row: Element) => (row.querySelector('.parasol-setting-label')?.textContent ?? '').trim().toLowerCase()
const rowsIn = (scope: Element) => [...scope.querySelectorAll<HTMLElement>(SETTING_ROW)].filter((r) => r.closest('[data-setting-rows]') === scope)

/** The nearest ancestor that scrolls up and down. */
function scrollerOf(el: HTMLElement): HTMLElement | null {
	for (let n = el.parentElement; n; n = n.parentElement) {
		const y = getComputedStyle(n).overflowY
		if ((y === 'auto' || y === 'scroll') && n.scrollHeight > n.clientHeight) return n
	}
	return null
}

/**
 * Puts the keyboard on a row, scrolled clear of the list's edge fades. `quiet` (design rule 32):
 * no ring until the first key, for a page just opened (the keys work at once).
 */
export function focusSettingRow(row: HTMLElement | null | undefined, options: { quiet?: boolean } = {}) {
	if (!row) return
	if (options.quiet) focusOnEntry(row)
	else row.focus({ preventScroll: true })
	revealRow(scrollerOf(row), row, SETTING_ROW)
}

/** The row the keyboard was last on in `scope` (this page), else its first. */
export function settingRowToFocus(scope: Element | null | undefined): HTMLElement | undefined {
	if (!scope) return undefined
	const rows = rowsIn(scope)
	const last = lastLabel.get(pageKey(scope))
	return rows.find((r) => labelOf(r) === last) ?? rows[0]
}

const lastLabel = new Map<string, string>()
const pageKey = (scope: Element) => scope.closest('[data-settings-page]')?.getAttribute('data-settings-page') ?? scope.getAttribute('data-setting-rows') ?? ''

export function settingRows(options: () => SettingRowsOptions = () => ({})): Attachment<HTMLElement> {
	return (scope) => {
		scope.setAttribute('data-setting-rows', scope.getAttribute('data-setting-rows') ?? '')
		/** The row whose dropdown or popover the keyboard opened: focus comes back to it. */
		let opened: HTMLElement | null = null
		/** The row whose control the pointer pressed last: Esc there isn't ours. A key that moves focus clears it. */
		let pointed: HTMLElement | null = null
		let typed = { text: '', at: 0 }

		const go = (rows: HTMLElement[], i: number) => focusSettingRow(rows[(i + rows.length) % rows.length])

		function activate(row: HTMLElement) {
			pointed = null
			// A disabled setting: the keyboard can stop on it (to hear why) but not work it.
			if (row.hasAttribute('data-disabled')) return
			const c = controlOf(row)
			if (!c) return
			const role = c.getAttribute('role')
			if (role === 'switch' || role === 'checkbox' || (c instanceof HTMLInputElement && c.type === 'checkbox')) {
				c.click()
				return
			}
			if (c.matches(OWN_ARROWS) || c instanceof HTMLInputElement) {
				c.focus()
				return
			}
			c.focus()
			if (role === 'combobox') {
				// A Select opens from the keyboard on its chosen option (a click opens it for the pointer).
				c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
			} else {
				c.click()
			}
			if (c.getAttribute('aria-expanded') !== null || c.hasAttribute('aria-haspopup')) {
				opened = row
				// Some pickers keep focus on their trigger while open: when it closes, back to the row.
				const watch = new MutationObserver(() => {
					if (c.getAttribute('aria-expanded') === 'true') return
					watch.disconnect()
					requestAnimationFrame(() => {
						const a = document.activeElement
						if (opened === row && (a === c || a === document.body || !a || row.contains(a))) {
							opened = null
							focusSettingRow(row)
						}
					})
				})
				watch.observe(c, { attributes: true, attributeFilter: ['aria-expanded'] })
			}
		}

		function typeahead(key: string, rows: HTMLElement[], at: number) {
			const now = Date.now()
			const k = key.toLowerCase()
			const fresh = now - typed.at > TYPEAHEAD_MS
			const same = !fresh && [...typed.text].every((ch) => ch === k)
			typed = { text: fresh || same ? k : typed.text + k, at: now }
			// The same letter again steps through the rows that start with it.
			const start = same || fresh ? at + 1 : at
			for (let i = 0; i < rows.length; i++) {
				const r = rows[(start + i) % rows.length]
				if (labelOf(r).startsWith(typed.text)) return focusSettingRow(r)
			}
		}

		function onkeydown(e: KeyboardEvent) {
			if (e.defaultPrevented || e.isComposing) return
			const target = e.target
			if (!(target instanceof HTMLElement)) return
			const row = target.closest<HTMLElement>(SETTING_ROW)
			if (!row || row.closest('[data-setting-rows]') !== scope) return
			const rows = rowsIn(scope)
			const at = rows.indexOf(row)
			const onRow = target === row
			const mods = e.altKey || e.metaKey || e.ctrlKey
			const take = () => {
				e.preventDefault()
				e.stopPropagation()
			}
			if (mods) return

			if (e.key === 'Tab' || onRow) pointed = null
			if (!onRow) {
				const open = target.getAttribute('aria-expanded') === 'true'
				if (e.key === 'Escape' && pointed === row) return
				if (e.key === 'Escape' && !open) {
					take()
					focusSettingRow(row)
				} else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.shiftKey && !open && !target.closest(OWN_ARROWS)) {
					take()
					go(rows, at + (e.key === 'ArrowDown' ? 1 : -1))
				}
				return
			}

			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
				take()
				go(rows, at + (e.key === 'ArrowDown' ? 1 : -1))
			} else if (e.key === 'Home' || e.key === 'End') {
				take()
				go(rows, e.key === 'Home' ? 0 : rows.length - 1)
			} else if (e.key === 'Enter' || e.key === ' ') {
				take()
				activate(row)
			} else if (e.key === 'ArrowLeft') {
				if (options().onleave?.()) take()
			} else if (e.key.length === 1 && /\S/.test(e.key) && !e.shiftKey) {
				take()
				typeahead(e.key, rows, at)
			}
		}

		function onfocusin(e: FocusEvent) {
			const target = e.target
			if (!(target instanceof HTMLElement)) return
			const row = target.closest<HTMLElement>(SETTING_ROW)
			if (row && row.closest('[data-setting-rows]') === scope) lastLabel.set(pageKey(scope), labelOf(row))
			// A dropdown the keyboard opened has closed, handing focus back to its trigger: back to the row.
			if (opened && row === opened && target !== row && !(e.relatedTarget instanceof Node && scope.contains(e.relatedTarget))) {
				opened = null
				focusSettingRow(row)
			}
		}

		function onpointerdown(e: PointerEvent) {
			const row = e.target instanceof Element ? e.target.closest<HTMLElement>(SETTING_ROW) : null
			pointed = row && row.closest('[data-setting-rows]') === scope ? row : null
		}

		scope.addEventListener('keydown', onkeydown, true)
		scope.addEventListener('focusin', onfocusin)
		scope.addEventListener('pointerdown', onpointerdown, true)
		return () => {
			scope.removeEventListener('keydown', onkeydown, true)
			scope.removeEventListener('focusin', onfocusin)
			scope.removeEventListener('pointerdown', onpointerdown, true)
		}
	}
}
