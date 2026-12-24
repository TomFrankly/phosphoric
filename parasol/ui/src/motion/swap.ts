/**
 * A layout that switches between two arrangements (one column and two, say) changes as one
 * motion instead of a hard cut, with a view transition (`document.startViewTransition`).
 *
 * - The caller names the parts that exist in both layouts with `view-transition-name`, only while
 *   `<html>` has the class `SWAP_CLASS` (so names never clash outside a swap). A named part
 *   travels and resizes from its old box to its new one; a part only in one layout fades in or out;
 *   the rest crossfades. A part whose content stays and only reflows (the editor column) also
 *   gets `view-transition-class: parasol-reflow` (`REFLOW`): it shows its new layout at once while its
 *   box glides, instead of crossfading two copies of the same text.
 * - Each snapshot keeps its own size (no stretched text): it is drawn at its natural size from its
 *   top-left corner and clipped to the box as the box moves. Transform, opacity and a clip only on
 *   the page (design rule 12); the browser animates the snapshots, so nothing is laid out per frame.
 * - The duration follows the distance (design rule 61): `travelDuration` of how far the caller's
 *   `distance()` changed across the swap (layout px), on the `in` curve (the reveal/FLIP curve).
 * - Reduced motion (the OS setting): a plain crossfade over `--parasol-duration-fade`, nothing moves.
 *   `reduced: true` (Disable animations), no view transitions (older engines, jsdom) or a swap
 *   already running: the update just runs.
 */
import { motionReduced } from './reduced'
import { travelDuration } from './travel'

export const SWAP_CLASS = 'parasol-layout-swap'
const FADE_CLASS = 'parasol-layout-swap-fade'
/** `view-transition-class` for a part whose content stays and only reflows (see below). */
export const REFLOW = 'parasol-reflow'

const CSS = `
:root.${SWAP_CLASS}::view-transition-group(*),
:root.${SWAP_CLASS}::view-transition-old(*),
:root.${SWAP_CLASS}::view-transition-new(*) {
	animation-duration: var(--parasol-swap-ms, 200ms);
	animation-timing-function: var(--parasol-ease-in, cubic-bezier(0.3, 0, 0.2, 1));
}
:root.${SWAP_CLASS}::view-transition-group(*) { overflow: clip; }
:root.${SWAP_CLASS}::view-transition-old(*),
:root.${SWAP_CLASS}::view-transition-new(*) {
	inline-size: 100%;
	block-size: 100%;
	object-fit: none;
	object-position: left top;
}
/* A part that only reflows (same content, new width): no crossfade of two copies, the new
   layout shows at once and its box glides to its size. */
:root.${SWAP_CLASS}::view-transition-old(*.${REFLOW}) { display: none; }
:root.${SWAP_CLASS}::view-transition-new(*.${REFLOW}) { animation: none; }
:root.${FADE_CLASS}::view-transition-group(*),
:root.${FADE_CLASS}::view-transition-old(*),
:root.${FADE_CLASS}::view-transition-new(*) {
	animation-duration: var(--parasol-duration-fade, 120ms);
	animation-timing-function: var(--parasol-ease-standard, ease);
}
`

const styled = new WeakSet<Document>()
function adoptStyles(doc: Document) {
	if (styled.has(doc)) return
	const view = doc.defaultView
	if (!view || !('adoptedStyleSheets' in doc)) return
	const sheet = new view.CSSStyleSheet()
	sheet.replaceSync(CSS)
	doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
	styled.add(doc)
}

type ViewTransitionDoc = Document & { startViewTransition?: (update: () => Promise<void> | void) => ViewTransition }

let running: ViewTransition | null = null

/**
 * Runs `update` (which changes the layout and resolves once the DOM shows it, e.g. after Svelte's
 * `tick()`) as a swap. `distance` measures what moves (layout px), before and after the update.
 * Resolves when the update has run; `onfinish` runs once the motion has (at once when there is
 * none), to clear what the caller set up for it.
 */
export async function swapLayout(
	update: () => Promise<void> | void,
	{ doc = document, distance, reduced = false, onfinish }: { doc?: Document; distance?: () => number; reduced?: boolean; onfinish?: () => void } = {},
): Promise<void> {
	const d = doc as ViewTransitionDoc
	const view = doc.defaultView
	if (reduced || running || typeof d.startViewTransition !== 'function' || !view) {
		await update()
		onfinish?.()
		return
	}
	const fade = motionReduced(doc)
	adoptStyles(doc)
	const root = doc.documentElement
	const before = distance?.() ?? 0
	root.classList.add(fade ? FADE_CLASS : SWAP_CLASS)
	const vt = d.startViewTransition(async () => {
		await update()
		const moved = Math.abs((distance?.() ?? before) - before)
		root.style.setProperty('--parasol-swap-ms', `${travelDuration(moved)}ms`)
	})
	running = vt
	const done = () => {
		if (running === vt) running = null
		root.classList.remove(SWAP_CLASS, FADE_CLASS)
		root.style.removeProperty('--parasol-swap-ms')
		onfinish?.()
	}
	vt.finished.then(done, done)
	await vt.updateCallbackDone.catch(() => {})
}
