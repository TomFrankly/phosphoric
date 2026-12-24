// Keep the page still when an overlay locks scrolling.
//
// Bits UI's body scroll lock (Dialog, Select, DropdownMenu, ContextMenu: `preventScroll`, on by
// default) sets `overflow: hidden` on <body>. On a document that scrolls, that hides the
// viewport's scrollbar and its track, so the viewport grows by the scrollbar's width. Bits makes
// up for it with `padding-right` on <body>, which keeps text in place but not anything placed
// against the viewport: fixed and sticky bars, a fixed corner button, a full-width background.
// They all move sideways while the overlay is open.
//
// `keepScrollGutter()` swaps that padding for the scrollbar itself while the lock is on: <html>
// keeps `overflow-y: scroll`, so its track stays (with nothing to scroll, as a window's does
// behind a sheet), and <body> is held still: fixed to the viewport (`inset: 0`), it becomes the
// page's scroller (Bits' `overflow: hidden` makes it one), scrolled to the page's offset, so the
// page can't scroll under the overlay. The viewport is the same width and nothing under the
// overlay moves, sticky bars (a site's header) included: they stick to <body>'s scrollport as they
// stuck to the viewport's. (Holding <body> with `top: -offset` instead would carry a sticky header
// up off the screen with the page.) The page's scroll offset is put back when the lock comes off.
// A page that is already held (a full-screen view) is left as it is.
//
// Not `scrollbar-gutter: stable`: Chromium drops a styled (::-webkit-scrollbar) root scrollbar's
// gutter once the root's overflow is hidden, which the kit's scrollbars.css always is.
//
// It watches <body>'s inline style, since that's where Bits applies and removes the lock, and
// acts on Bits' own sign that it padded for a scrollbar (`--scrollbar-width`). Pages with overlay
// scrollbars, short pages and app shells get no padding from Bits, so nothing changes there.
// Mutation callbacks run before the next paint, so the padded frame is never drawn.
//
// The kit's overlay wrappers call it when they mount; it installs once per document.
// Unit tested in scroll-gutter.test.ts; scroll-lock.spec.ts checks every overlay in Chromium.

/** Bits' sign that it padded <body> for a hidden scrollbar. */
const LOCK_MARK = '--scrollbar-width'
const PADDING = ['padding-right', 'margin-right'] as const

type Inline = { value: string; priority: string }
type Keeper = {
	/** <body>'s own padding and margin, as last seen without the lock. */
	unlocked: Map<string, Inline>
	/** What the hold changed, as it was before, while the page is held. */
	held: Inline[] | null
	/** The page's scroll offset when the hold began. */
	at: { x: number; y: number }
}

/** The inline styles a hold sets: [element, property, value]. <body> fills the viewport and is scrolled to the page's offset. */
const HOLD: [0 | 1, string, string][] = [
	[0, 'overflow-y', 'scroll'],
	[1, 'position', 'fixed'],
	[1, 'top', '0px'],
	[1, 'left', '0px'],
	[1, 'right', '0px'],
	[1, 'bottom', '0px'],
]

const keepers = new WeakMap<Document, Keeper>()

function read(style: CSSStyleDeclaration, prop: string): Inline {
	return { value: style.getPropertyValue(prop), priority: style.getPropertyPriority(prop) }
}

function write(style: CSSStyleDeclaration, prop: string, { value, priority }: Inline) {
	if (value) style.setProperty(prop, value, priority)
	else style.removeProperty(prop)
}

function update(doc: Document, keeper: Keeper) {
	const body = doc.body
	const root = doc.documentElement
	const win = doc.defaultView
	if (!body || !win) return
	const locked = body.style.getPropertyValue(LOCK_MARK) !== ''
	const els = [root, body]
	if (!locked) {
		if (keeper.held) {
			const held = keeper.held
			keeper.held = null
			HOLD.forEach(([el, prop], i) => write(els[el].style, prop, held[i]))
			win.scrollTo({ left: keeper.at.x, top: keeper.at.y, behavior: 'instant' })
		}
		for (const prop of PADDING) keeper.unlocked.set(prop, read(body.style, prop))
		return
	}
	// Bits' padding stands in for the scrollbar, which stays: put back the page's own. Bits restores
	// the same values from its snapshot when the lock comes off. This runs while the page is held
	// too: a second overlay opened over the first (a menu in a dialog) can pad <body> again. Only
	// a change is written, since every write comes back as a mutation record.
	for (const prop of PADDING) {
		const own = keeper.unlocked.get(prop) ?? { value: '', priority: '' }
		const now = read(body.style, prop)
		if (now.value !== own.value || now.priority !== own.priority) write(body.style, prop, own)
	}
	if (keeper.held) return
	// Already held still (a full-screen view): its scrollbar stays as it is.
	if (win.getComputedStyle(body).position === 'fixed') return
	keeper.at = { x: win.scrollX, y: win.scrollY }
	keeper.held = HOLD.map(([el, prop]) => read(els[el].style, prop))
	for (const [el, prop, value] of HOLD) els[el].style.setProperty(prop, value)
	body.scrollTop = keeper.at.y
	body.scrollLeft = keeper.at.x
}

/** Start keeping the scrollbar gutter while Bits UI locks scrolling. Safe to call often. */
export function keepScrollGutter(doc: Document | undefined = globalThis.document): void {
	if (!doc?.documentElement || typeof MutationObserver === 'undefined' || keepers.has(doc)) return
	const keeper: Keeper = { unlocked: new Map(), held: null, at: { x: 0, y: 0 } }
	keepers.set(doc, keeper)
	const start = () => {
		if (!doc.body) return
		update(doc, keeper)
		// Our own writes come back as records; `update` is idempotent, so they settle at once.
		new MutationObserver(() => update(doc, keeper)).observe(doc.body, { attributes: true, attributeFilter: ['style'] })
	}
	if (doc.body) start()
	else doc.addEventListener('DOMContentLoaded', start, { once: true })
}
