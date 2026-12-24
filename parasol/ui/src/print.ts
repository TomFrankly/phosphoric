// Print / Save as PDF for a page.
// `printPage()` prints the document alone, as a word processor does:
//
//   import { printPage } from '@parasolui/ui/print'
//   await printPage({ footer: { words: count.words, wpm } })
//
// - Only the document prints. The page's box (`host`: PageShell's scroll area, which carries
//   `data-print-page`, when none is given) is marked `data-print-host` and the root gets
//   `parasol-print-page`; print.css then hides everything that isn't the host, around it or in it, and
//   lets the boxes around it grow to the document's length, so no sidebar, bar or pane prints and
//   the text isn't cut at the window's height.
// - The host and every box around it that scrolls are scrolled to the top first and put back after.
// - An `@page` rule sets the orientation and a 0.5in margin (`margin`).
// - What's folded is unfolded: closed `<details>` in the page open and close again after, and
//   `expand` runs the app's own unfolding (it returns its undo). The editor's toggles and collapsed
//   code blocks print unfolded by its stylesheet (editor-doc.css), with nothing to put back.
// - `footer` adds a line at the end of the document: the word count and the reading time
//   ("1,234 words · ~8:13 at 150 wpm", WritingStatus's words), or a text of the app's own.
// - Links print readably (print.css): underlined, with the address after a link to another site.
//
// Everything is put back on `afterprint`, or at once if printing throws. ThemeState prints in the
// light theme by itself. Unit tested in print.test.ts.
import { readingSpeed, readingText, wordsText } from './components/writing/status'

export type PrintFooter = string | { words: number; wpm?: number }

export type PrintOptions = {
	/** The document's box. Default: the page shown (`printHost()`). */
	host?: HTMLElement | null
	/** The paper's orientation. Default portrait. */
	orientation?: 'portrait' | 'landscape'
	/** The paper's margin, any CSS length. Default `PRINT_MARGIN` (0.5in). */
	margin?: string
	/** A last line: the word count and reading time (`{ words, wpm }`, wpm 150 when left out), or a text. None by default. */
	footer?: PrintFooter | null
	/** Unfolds what the app folds (sections, clipped notes) before printing; returns how to fold it back. */
	expand?: () => (() => void) | void
	/** Prints. Default `window.print`. */
	print?: () => void | Promise<void>
}

/** The paper's margin when none is given. */
export const PRINT_MARGIN = '0.5in'
/** On the root while printPage prints: print.css prints only the host then. */
export const PRINTING_CLASS = 'parasol-print-page'

/** The page to print when none is named: the `[data-print-page]` holding the focus, else the first one shown. */
export function printHost(root: ParentNode = document): HTMLElement | null {
	const pages = [...root.querySelectorAll<HTMLElement>('[data-print-page]')]
	const active = document.activeElement
	return pages.find((p) => active && p.contains(active)) ?? pages.find((p) => p.getClientRects().length > 0) ?? pages[0] ?? null
}

/** The footer's line: "1,234 words · ~8:13 at 150 wpm", or the text as given. */
export function printFooterText(footer: PrintFooter, locale?: string): string {
	if (typeof footer === 'string') return footer
	const wpm = readingSpeed(footer.wpm ?? NaN)
	return `${wordsText(footer.words, 0, locale)} · ${readingText(footer.words, wpm)}`
}

const scrolls = (el: Element) => {
	const style = getComputedStyle(el)
	const y = /auto|scroll|overlay/.test(style.overflowY) && el.scrollHeight > el.clientHeight
	const x = /auto|scroll|overlay/.test(style.overflowX) && el.scrollWidth > el.clientWidth
	return y || x || el.scrollTop !== 0 || el.scrollLeft !== 0
}

/** The print still waiting for its `afterprint`: a new one puts its page back first. */
let pending: (() => void) | null = null

/**
 * Prints the document alone (see the top of this file) and puts the page back after. Resolves
 * once the browser's print has returned. Does nothing without a host.
 */
export async function printPage(options: PrintOptions = {}): Promise<void> {
	const host = options.host === undefined ? printHost() : options.host
	if (!host) return
	pending?.()
	const doc = host.ownerDocument
	const win = doc.defaultView ?? window
	const root = doc.documentElement

	root.classList.add(PRINTING_CLASS)
	host.setAttribute('data-print-host', '')

	// Scrolled to the top: the host, every box around it that scrolls, and the window.
	const scrolled: { el: Element; top: number; left: number }[] = []
	const toTop = (el: Element | null) => {
		if (!el || scrolled.some((s) => s.el === el)) return
		scrolled.push({ el, top: el.scrollTop, left: el.scrollLeft })
		el.scrollTop = 0
		el.scrollLeft = 0
	}
	for (let el: Element | null = host; el && el !== doc.body && el !== root; el = el.parentElement) if (el === host || scrolls(el)) toTop(el)
	toTop(doc.scrollingElement)
	const windowAt = { x: win.scrollX, y: win.scrollY }
	if (windowAt.x || windowAt.y) win.scrollTo(0, 0)

	const page = doc.createElement('style')
	page.dataset.parasolPrint = ''
	page.textContent = `@page { size: ${options.orientation ?? 'portrait'}; margin: ${options.margin ?? PRINT_MARGIN}; }`
	doc.head.appendChild(page)

	let footer: HTMLElement | null = null
	if (options.footer != null) {
		footer = doc.createElement('div')
		footer.className = 'parasol-print-footer'
		// For paper only: not on screen, shown by print.css (an important rule beats this inline one;
		// `hidden` wouldn't do, a kit's base layer hides it with !important).
		footer.style.display = 'none'
		footer.textContent = printFooterText(options.footer)
		host.appendChild(footer)
	}

	const closed = [...host.querySelectorAll('details')].filter((d) => !d.open)
	for (const d of closed) d.open = true
	let fold: (() => void) | undefined
	try {
		const undo = options.expand?.()
		if (typeof undo === 'function') fold = undo
	} catch {
		fold = undefined
	}

	let done = false
	const cleanup = () => {
		if (done) return
		done = true
		if (pending === cleanup) pending = null
		win.removeEventListener('afterprint', cleanup)
		page.remove()
		footer?.remove()
		for (const d of closed) d.open = false
		try {
			fold?.()
		} catch {
			/* the app's own undo: the rest is still put back */
		}
		host.removeAttribute('data-print-host')
		root.classList.remove(PRINTING_CLASS)
		for (const s of scrolled) {
			s.el.scrollTop = s.top
			s.el.scrollLeft = s.left
		}
		if (windowAt.x || windowAt.y) win.scrollTo(windowAt.x, windowAt.y)
	}
	win.addEventListener('afterprint', cleanup)
	pending = cleanup
	try {
		await (options.print ?? (() => win.print()))()
	} catch (e) {
		cleanup()
		throw e
	}
}
