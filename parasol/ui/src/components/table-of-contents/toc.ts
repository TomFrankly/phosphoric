/**
 * The table of contents' helpers, pure DOM: a page's headings, and which one is being read.
 * TableOfContents draws them; PageTableOfContents
 * keeps them current.
 */

export type TocHeading = {
	id: string
	text: string
	/** 1 for the top level shown, 2 for the level under it, and so on. */
	depth: number
}

/** The headings a page's table of contents lists. */
export const TOC_HEADINGS = 'h1, h2, h3'

/** Mark an element (or a part of the page) with this to keep its headings out of the table of contents. */
export const TOC_SKIP = 'data-toc-skip'

/**
 * The page's heading elements (h1–h3 by default) that have text, in order, leaving out any
 * inside `[data-toc-skip]`.
 */
export function headingElements(root: ParentNode, selector = TOC_HEADINGS): HTMLElement[] {
	return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter((el) => !el.closest(`[${TOC_SKIP}]`) && text(el))
}

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()

/**
 * The page's headings for the table of contents (from `root`, or the elements `headingElements`
 * already found in it). Depth counts from the highest level the page
 * uses, so a page of h2s and h3s reads 1 and 2. Ids are the headings' places in the page
 * (`toc-0`, `toc-1`…): nothing is written into the page, so an editor's own DOM is left alone.
 * `headingElements(root)[index]` finds the element again.
 */
export function pageHeadings(root: ParentNode | readonly HTMLElement[], selector = TOC_HEADINGS): TocHeading[] {
	// Already found (headingElements), or found here.
	const found = Array.isArray(root) ? (root as readonly HTMLElement[]) : headingElements(root as ParentNode, selector)
	if (found.length === 0) return []
	const levels = found.map((el) => level(el))
	let top = Infinity
	for (const l of levels) if (l < top) top = l
	return found.map((el, index) => ({ id: `toc-${index}`, text: text(el), depth: levels[index] - top + 1 }))
}

/** A heading's level: h2 is 2; an element with `aria-level` uses that. */
function level(el: HTMLElement): number {
	const aria = Number(el.getAttribute('aria-level'))
	if (aria) return aria
	const n = Number(el.tagName[1])
	return Number.isFinite(n) && n > 0 ? n : 1
}

/** The same headings (an edit that changed none of them needn't draw the table again). */
export function sameHeadings(a: TocHeading[], b: TocHeading[]): boolean {
	return a.length === b.length && a.every((h, i) => h.id === b[i].id && h.text === b[i].text && h.depth === b[i].depth)
}

/**
 * The heading being read: the last heading at or above `line` (px from the top of the
 * scroll area). -1 above the first heading.
 */
export function currentHeading(tops: number[], line: number): number {
	let current = -1
	for (let i = 0; i < tops.length; i++) {
		if (tops[i] <= line) current = i
		else break
	}
	return current
}

/**
 * Focus a heading the table of contents jumped to, without scrolling. A heading in an editor
 * (contenteditable) gets the caret at its start, as Google Docs' outline does; any other heading
 * takes focus itself (tabindex -1), so the keyboard and a screen reader carry on from there.
 */
export function focusHeading(el: HTMLElement): void {
	const host = el.closest<HTMLElement>('[contenteditable]:not([contenteditable="false"])')
	if (host) {
		host.focus({ preventScroll: true })
		const selection = el.ownerDocument.getSelection()
		if (selection) {
			const range = el.ownerDocument.createRange()
			range.setStart(el, 0)
			range.collapse(true)
			selection.removeAllRanges()
			selection.addRange(range)
		}
		return
	}
	if (!el.hasAttribute('tabindex')) el.tabIndex = -1
	el.focus({ preventScroll: true })
}
