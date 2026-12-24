// Say something to screen readers: `announce('3 results')` (audit pattern 6).
//
// Status boxes that are mounted already holding their text are often skipped by screen readers;
// a live region has to exist first and then change. So there is one polite and one assertive
// visually-hidden region per document (or shadow root), created on the first call and kept. The
// text is cleared, then set a moment later, so a change is always a change: the same message
// said twice still announces twice. The kit Toaster announces through this too, so a toast and a
// status message share one pair of regions.
//
//   announce('Moved to position 3')                        // polite: waits for a pause
//   announce('Couldn’t reach Notion', { assertive: true }) // interrupts: errors only
//   announce('12 results', { root: shadowRoot })           // a content-script shadow root
//
// Don't announce what focus or a changed control already says. Use it for results that change
// without focus moving: a count after filtering, a reorder, a capture result, a page change.
// Tailwind's `sr-only` utility is the class for hidden text in templates; the regions here carry
// the same rules inline so they also work in a shadow root with no stylesheet.
//
// Regions carry `data-parasol-announcer="polite|assertive"`. Unit tested in announce.test.ts.

export type AnnounceOptions = {
	/** role=alert-style interruption. Errors only. */
	assertive?: boolean
	/** Where the regions live (default: the document). */
	root?: Document | ShadowRoot
}

/** The inline rules behind Tailwind's `sr-only`, for hidden text outside the stylesheet's reach. */
export const SR_ONLY_STYLE =
	'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);clip-path:inset(50%);white-space:nowrap;border:0'

/** How long the region stays empty before the text goes in. */
export const ANNOUNCE_DELAY_MS = 60
/** How long a message stays in the region (stale text is reachable in browse mode). */
export const ANNOUNCE_CLEAR_MS = 8000

type Kind = 'polite' | 'assertive'
type Region = { el: HTMLElement; timer?: ReturnType<typeof setTimeout>; clear?: ReturnType<typeof setTimeout> }

const regions = new WeakMap<Node, Partial<Record<Kind, Region>>>()

function regionFor(root: Document | ShadowRoot, kind: Kind): Region {
	const forRoot = regions.get(root) ?? {}
	regions.set(root, forRoot)
	const existing = forRoot[kind]
	if (existing?.el.isConnected) return existing
	const doc = root instanceof Document ? root : root.ownerDocument
	const el = doc.createElement('div')
	el.setAttribute('data-parasol-announcer', kind)
	el.setAttribute('aria-live', kind)
	el.setAttribute('aria-atomic', 'true')
	// `role=status` / `alert` are implied by aria-live on most readers; some need the role too.
	el.setAttribute('role', kind === 'assertive' ? 'alert' : 'status')
	el.setAttribute('style', SR_ONLY_STYLE)
	const host = root instanceof Document ? (root.body ?? root.documentElement) : root
	host.append(el)
	const region: Region = { el }
	forRoot[kind] = region
	return region
}

/** Say `text` to screen readers. Empty text is ignored. */
export function announce(text: string, { assertive = false, root }: AnnounceOptions = {}): void {
	if (!text) return
	const target = root ?? document
	const region = regionFor(target, assertive ? 'assertive' : 'polite')
	clearTimeout(region.timer)
	clearTimeout(region.clear)
	region.el.textContent = ''
	region.timer = setTimeout(() => {
		region.el.textContent = text
		region.clear = setTimeout(() => (region.el.textContent = ''), ANNOUNCE_CLEAR_MS)
	}, ANNOUNCE_DELAY_MS)
}

/** How long a search waits after the last key before its count is said. */
export const RESULTS_DELAY_MS = 400

/**
 * Says how many results a search or filter left, once it settles: "3 results", "1 note",
 * "No results". Call what it returns from an effect with the search as it is now (`''` for none),
 * the count, and whether the results are still on their way; return its cleanup from the effect.
 * What shows when the page opens isn't said, nor is a cleared search, nor a count that changes
 * under the same search (a row deleted): only a new search is.
 *
 *   const say = resultsAnnouncer()
 *   $effect(() => say(query, items.length, { waiting: loading }))
 */
export function resultsAnnouncer() {
	let last: string | null = null
	let due = false
	return (query: string, count: number, { waiting = false, words = ['result', 'results'] }: { waiting?: boolean; words?: readonly [one: string, many: string] } = {}) => {
		if (last === null) last = query
		if (query !== last) {
			last = query
			due = !!query
		}
		if (!due || waiting) return
		const t = setTimeout(() => {
			due = false
			announce(count ? `${count.toLocaleString()} ${count === 1 ? words[0] : words[1]}` : `No ${words[1]}`)
		}, RESULTS_DELAY_MS)
		return () => clearTimeout(t)
	}
}

/** Empty both regions now (a screen change that makes the last message stale). */
export function clearAnnouncements(root: Document | ShadowRoot = document): void {
	const forRoot = regions.get(root)
	for (const region of Object.values(forRoot ?? {})) {
		clearTimeout(region.timer)
		clearTimeout(region.clear)
		region.el.textContent = ''
	}
}
