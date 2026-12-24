// Typing in a list's search scrolls it back to the top (design rule 22).
//
// A list scrolled part-way down that is then filtered keeps its scroll offset, so the first
// match (the highlighted row) can sit above the view. Every searchable list resets its scroll
// when its query changes, the same way:
//
// - In a template, on the list: `{@attach searchScrollsToTop(query)}` (or
//   `searchScrollsToTop(query, () => scroller)` when an outer box scrolls). The attachment re-runs
//   whenever `query` changes and scrolls the element to its top; it does nothing when the list
//   first mounts, so a list that opens on its chosen row stays there.
// - Elsewhere (a query handler, a list that isn't mounted with the query): `scrollListToTop(el)`.
//
// scrollTop is a layout length, so 0 is right at any popup scale. The scroll this causes sets
// pointer intent's `data-pointer-idle` (the keyboard keeps the list), and the first row is the
// one `revealRow` would scroll to the top for anyway, so the two never pull different ways.
import type { Attachment } from 'svelte/attachments'

/** Scroll a list back to its top. */
export function scrollListToTop(list: Element | null | undefined): void {
	if (!list) return
	if (list.scrollTop !== 0) list.scrollTop = 0
}

const lastQuery = new WeakMap<Element, unknown>()

/**
 * Scrolls the element it's attached to back to the top whenever `query` changes (not when it
 * first mounts). `{@attach searchScrollsToTop(query)}` on a list's scroller; when the rows
 * scroll in an outer box (a list inside a page or a popover body), pass it as `scroller`.
 */
export function searchScrollsToTop(
	query: unknown,
	scroller?: () => Element | null | undefined,
): Attachment<HTMLElement> {
	return (node) => {
		if (lastQuery.has(node) && !Object.is(lastQuery.get(node), query)) {
			scrollListToTop(scroller ? scroller() : node)
		}
		lastQuery.set(node, query)
	}
}
