import { getContext, setContext } from 'svelte'
import { search } from '../../palette-search'
import { quickPickIndex, quickPickKeys } from '../../quick-pick'

/**
 * The kit menu's own keys beyond Bits UI's:
 *
 * - **Type to filter** (`filterable`): in a menu of more than FILTER_FROM rows, a letter opens a
 *   search line at the top instead of jumping to the next row starting with it. The rows that
 *   don't match hide, headers and separators drop out while it filters, and the list goes back
 *   to the top. Backspace edits it, ↓ ↑ go into the rows, ↵ picks the first, Esc clears it (a
 *   second Esc closes the menu). A letter typed while a row has focus goes on into the search.
 * - **Number keys** (`quickPick`, design rule 31): in a menu of 2 to 9 fixed rows, 1–9 pick the
 *   matching row at once, and each row shows its number as a key chip. The digit never moves the
 *   highlight, so it can't fight the pointer. A menu long enough to filter gets no numbers.
 *
 * The rows are the kit's own: Item, CheckboxItem, RadioItem and SubTrigger rows count for the
 * filter; only Item rows take a number.
 */

/** More rows than this and typing filters the menu. */
export const FILTER_FROM = 10

const ROW = "[role='menuitem'], [role='menuitemcheckbox'], [role='menuitemradio']"
const CHROME = "[data-slot='dropdown-menu-separator'], [data-slot='dropdown-menu-label'], [data-slot='dropdown-menu-group-heading']"
const SHORTCUT = "[data-slot='dropdown-menu-shortcut']"

/** The rows of `menu` itself (not of a submenu inside it). */
export function menuRows(menu: HTMLElement): HTMLElement[] {
	return [...menu.querySelectorAll<HTMLElement>(ROW)].filter((row) => row.closest('[data-parasol-menu]') === menu)
}

/** A row's name: its text without its shortcut chips. */
export function rowName(row: HTMLElement): string {
	const copy = row.cloneNode(true) as HTMLElement
	for (const chip of copy.querySelectorAll(SHORTCUT)) chip.remove()
	return (copy.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/** A key that types a character: not a modifier chord, not a lone Space (which picks a row). */
export function typesText(event: KeyboardEvent): boolean {
	return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing && event.key !== ' '
}

/**
 * Hides the rows of `menu` that `query` doesn't find (the palette's search: word starts, initials,
 * letters in order from three) and, while it filters, its headers and separators. An empty query
 * shows everything again. Returns the rows left, in order.
 */
export function filterMenuRows(menu: HTMLElement, query: string): HTMLElement[] {
	const rows = menuRows(menu)
	const q = query.trim()
	const found = new Set(q ? search(rows.map((row) => ({ row, label: rowName(row) })), q).map((f) => f.item.row) : rows)
	for (const row of rows) row.hidden = !found.has(row)
	for (const part of menu.querySelectorAll<HTMLElement>(CHROME)) if (part.closest('[data-parasol-menu]') === menu) part.hidden = !!q
	return rows.filter((row) => found.has(row))
}

/** The Item rows a number key can pick, numbered 1–9 in order: the map is empty unless there are 2 to 9. */
export function quickPickRows(menu: HTMLElement): Map<HTMLElement, string> {
	const rows = menuRows(menu).filter((row) => row.dataset.slot === 'dropdown-menu-item' && !row.hidden)
	const keys = quickPickKeys(rows.map((row) => !row.hasAttribute('data-disabled')))
	return new Map(rows.flatMap((row, i) => (keys[i] ? [[row, keys[i]] as const] : [])))
}

/** The row a digit picks in `menu`, or null (wrong key, a modifier, not a quick-pick menu). */
export function quickPickRow(menu: HTMLElement, event: KeyboardEvent): HTMLElement | null {
	const numbered = quickPickRows(menu)
	const index = quickPickIndex(event, numbered.size)
	if (index < 0) return null
	for (const [row, key] of numbered) if (key === String(index + 1)) return row
	return null
}

/** What a kit menu's rows read from their menu: their number key, for the chip. */
export type MenuNumbers = { readonly keys: Map<HTMLElement, string> }
const NUMBERS = Symbol('parasol-menu-numbers')
export const setMenuNumbers = (numbers: MenuNumbers) => setContext(NUMBERS, numbers)
export const getMenuNumbers = () => getContext<MenuNumbers | undefined>(NUMBERS)
