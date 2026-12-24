/**
 * Theme switch (flourish 39): the old theme crossfades into the new one over
 * `--parasol-duration-fade`, instead of the whole window repainting in one frame. ThemePicker and
 * AppearanceSettings run their theme changes through it.
 *
 * `circle: true` grows the new theme out in a circle from the control instead. Off by default
 * since 2026-11-25: it reads as a flash across the whole window (a dark theme
 * sweeping over a light one), which distracts and can be hard on the eyes.
 *
 *   revealTheme(() => theme.set('dark'), { from: event })   // or a point, or the control
 *
 * - A view transition (`document.startViewTransition`): the browser snapshots the old window,
 *   `update` switches the theme, and the snapshots crossfade; with `circle`, the new one is clipped to a circle that grows
 *   from `from` until it covers the farthest corner. A clip only (design rule 12); nothing is
 *   laid out per frame.
 * - The duration follows the distance (rule 61): `travelDuration` of the circle's radius, on the
 *   `in` curve, so a corner control and a centred one feel the same speed.
 * - Reduced motion (the OS setting or setMotion's attribute): a plain crossfade over
 *   `--parasol-duration-fade`, nothing grows. `reduced: true` (Disable animations), no view
 *   transitions (older engines, jsdom) or a reveal already running: the update just runs.
 */
import { motionReduced } from './reduced'
import { travelDuration } from './travel'

export const REVEAL_CLASS = 'parasol-theme-reveal'
const FADE_CLASS = 'parasol-theme-reveal-fade'

const CSS = `
:root.${REVEAL_CLASS}::view-transition-old(root),
:root.${REVEAL_CLASS}::view-transition-new(root) {
	animation: none;
	mix-blend-mode: normal;
}
:root.${FADE_CLASS}::view-transition-old(root),
:root.${FADE_CLASS}::view-transition-new(root) {
	animation-duration: var(--parasol-duration-fade, 120ms);
	animation-timing-function: linear;
}
`

const styled = new WeakSet<Document>()
function adoptStyles(doc: Document) {
	const view = doc.defaultView
	if (styled.has(doc) || !view?.CSSStyleSheet) return
	const sheet = new view.CSSStyleSheet()
	if (typeof sheet.replaceSync !== 'function') return
	sheet.replaceSync(CSS)
	doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
	styled.add(doc)
}

export type RevealFrom = { x: number; y: number } | Element | Event | null | undefined

/** The point the circle grows from: a pointer event's point, an element's centre, or the window's centre. */
export function revealOrigin(from: RevealFrom, view: { innerWidth: number; innerHeight: number }): { x: number; y: number } {
	const centre = { x: view.innerWidth / 2, y: view.innerHeight / 2 }
	if (!from) return centre
	if (typeof Event !== 'undefined' && from instanceof Event) {
		const p = from as Partial<PointerEvent>
		// A key press (↵ on a card) has no point: grow from the control it was on.
		if (typeof p.clientX === 'number' && (p.clientX !== 0 || p.clientY !== 0)) return { x: p.clientX, y: p.clientY! }
		return from.target instanceof Element ? revealOrigin(from.target, view) : centre
	}
	if (typeof Element !== 'undefined' && from instanceof Element) {
		const r = from.getBoundingClientRect()
		if (!r.width && !r.height) return centre
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
	}
	return from as { x: number; y: number }
}

/** The radius that covers the whole window from `p`: the distance to its farthest corner. */
export function revealRadius(p: { x: number; y: number }, view: { innerWidth: number; innerHeight: number }): number {
	return Math.hypot(Math.max(p.x, view.innerWidth - p.x), Math.max(p.y, view.innerHeight - p.y))
}

type ViewTransitionDoc = Document & { startViewTransition?: (update: () => Promise<void> | void) => ViewTransition }

let running: ViewTransition | null = null

/** Runs `update` (a theme change) as a crossfade, or with `circle` a circular reveal from `from`. Resolves once the update has run. */
export async function revealTheme(
	update: () => Promise<void> | void,
	{ from, doc = document, reduced = false, circle = false }: { from?: RevealFrom; doc?: Document; reduced?: boolean; circle?: boolean } = {},
): Promise<void> {
	const d = doc as ViewTransitionDoc
	const view = doc.defaultView
	if (reduced || running || typeof d.startViewTransition !== 'function' || !view) {
		await update()
		return
	}
	const fade = !circle || motionReduced(doc)
	adoptStyles(doc)
	const root = doc.documentElement
	const origin = revealOrigin(from, view)
	const radius = revealRadius(origin, view)
	root.classList.add(fade ? FADE_CLASS : REVEAL_CLASS)
	const vt = d.startViewTransition(update)
	running = vt
	const done = () => {
		if (running === vt) running = null
		root.classList.remove(REVEAL_CLASS, FADE_CLASS)
	}
	vt.finished.then(done, done)
	if (!fade) {
		vt.ready.then(
			() => {
				const at = `${Math.round(origin.x)}px ${Math.round(origin.y)}px`
				root.animate(
					{ clipPath: [`circle(0px at ${at})`, `circle(${Math.ceil(radius)}px at ${at})`] },
					{
						duration: travelDuration(radius, { reduced: false }),
						easing: getComputedStyle(root).getPropertyValue('--parasol-ease-in').trim() || 'cubic-bezier(0.3, 0, 0.2, 1)',
						pseudoElement: '::view-transition-new(root)',
					},
				)
			},
			() => {},
		)
	}
	await vt.updateCallbackDone.catch(() => {})
}
