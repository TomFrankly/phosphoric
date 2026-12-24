/**
 * Settings search on the open page: with a search typed, the page shows only the settings
 * whose name or description has it, and marks the words. A section whose settings all miss hides
 * with its heading. When nothing on the page matches (it was found by a keyword), every setting
 * stays. The words are marked with the CSS Custom Highlight API (`::highlight(parasol-setting-match)`),
 * so the rows' own markup is never rewritten; a browser without it just shows fewer rows.
 */
import { SETTING_ROW } from './setting-keys'

export const SETTING_MISS_ATTR = 'data-search-miss'
export const SETTING_MATCH_HIGHLIGHT = 'parasol-setting-match'

const textOf = (row: Element) =>
	[row.querySelector('.parasol-setting-label'), row.querySelector('.parasol-setting-description')]
		.map((el) => el?.textContent ?? '')
		.join(' ')
		.toLowerCase()

type HighlightRegistry = { set(name: string, h: unknown): void; delete(name: string): void }
const registry = (): HighlightRegistry | undefined => (globalThis.CSS as unknown as { highlights?: HighlightRegistry } | undefined)?.highlights
const HighlightCtor = (): (new (...ranges: Range[]) => unknown) | undefined => (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight

/** Ranges of `term` in the label and description text of `row`. */
function rangesIn(row: Element, term: string): Range[] {
	const out: Range[] = []
	for (const part of [row.querySelector('.parasol-setting-label'), row.querySelector('.parasol-setting-description')]) {
		if (!part) continue
		const walker = part.ownerDocument.createTreeWalker(part, NodeFilter.SHOW_TEXT)
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const text = (node.textContent ?? '').toLowerCase()
			for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + term.length)) {
				const range = part.ownerDocument.createRange()
				range.setStart(node, at)
				range.setEnd(node, at + term.length)
				out.push(range)
			}
		}
	}
	return out
}

/** Narrows `body`'s setting rows to `term` and marks it; returns how many rows match. Call with '' to show all. */
export function searchSettings(body: Element, term: string): number {
	const q = term.trim().toLowerCase()
	const rows = [...body.querySelectorAll(SETTING_ROW)]
	const hits = q ? rows.filter((row) => textOf(row).includes(q)) : rows
	const narrow = !!q && hits.length > 0
	for (const row of rows) row.toggleAttribute(SETTING_MISS_ATTR, narrow && !hits.includes(row))
	for (const section of body.querySelectorAll('section')) {
		const own = [...section.querySelectorAll(SETTING_ROW)]
		section.toggleAttribute(SETTING_MISS_ATTR, narrow && own.length > 0 && own.every((row) => row.hasAttribute(SETTING_MISS_ATTR)))
	}
	const highlights = registry()
	const Ctor = HighlightCtor()
	if (highlights && Ctor) {
		if (narrow) highlights.set(SETTING_MATCH_HIGHLIGHT, new Ctor(...hits.flatMap((row) => rangesIn(row, q))))
		else highlights.delete(SETTING_MATCH_HIGHLIGHT)
	}
	return narrow ? hits.length : rows.length
}
