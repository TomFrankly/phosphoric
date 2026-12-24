/**
 * Gliding focus ring (the `focus-glide` flourish, packages/ui/flourishes/focus-glide.json).
 * When the keyboard moves focus (Tab, the arrow keys, Home / End, Page Up / Down) between nearby
 * controls, the ring glides from the old control to the new one instead of blinking across.
 * One listener per document, `installFocusGlide(document, { enabled: () => flag('focus-glide') })`
 * in the page's entry, after installFocusFit (so a ring that focus-fit moves inside is measured
 * where it really is). Design rule 24; docs: docs/shadcn.md, "Focus ring".
 *
 * - At rest the ring is still each control's own outline (twglobal.css, focus-fit.ts): insets,
 *   corners and clipping keep working. Only while a glide runs is the new control's outline hidden
 *   (`data-focus-gliding`) and a stand-in ring travels from the old ring's box to the new one; when
 *   it lands the stand-in goes and the real outline is back, in the same place.
 * - The stand-in is eight pieces in one `position: fixed` layer: four corners that only move and
 *   four sides that move and stretch along their length, so every frame is a transform (design
 *   rules, motion) and the 2px stroke never scales. Its colour, stroke and corners are the new
 *   control's outline (the --parasol-focus-ring-* tokens), its timing --parasol-duration-fast and
 *   --parasol-ease-standard (0ms under reduced motion and Disable animations: the ring jumps).
 * - Positions go through fixedFrameOf / toFixedFrame (CLAUDE.md, popup scale): the layer sits in
 *   the scaled card or the floating layer, where a layout pixel isn't a screen pixel.
 * - It glides only when all of this holds, and otherwise the ring jumps as before:
 *   - a navigation key was pressed just before the focus moved, with no pointer press, move or
 *     wheel since (pointer intent, design rule 21), and the new control matches :focus-visible;
 *     a list the wheel took over (`data-pointer-idle="scroll"`) never glides;
 *   - both controls are in the same glide region (`GLIDE_REGION`: a `[data-focus-glide]`
 *     container such as the property list, or a kit switcher, tab list, menu or listbox), so a
 *     ring never travels out of a menu, into a submenu or across the popup;
 *   - both are in the same scroll container and fully inside its visible box, and close together
 *     (at most `NEAR_PX` layout px apart);
 *   - both draw an outline ring (text fields draw a halo, rule 8) and forced colours are off;
 *   - the new control is not a row with its own fill (`FILLED_ROW`: menu items and options). The
 *     fill jumps to the row on the key press, so a ring gliding after it split the one marker in
 *     two for 120ms (the hover state read as different from the focus ring).
 *     In a menu the ring jumps with the fill; it glides where it is the only marker (the
 *     property list, tabs, switchers).
 */
import { fixedFrameOf, toFixedFrame, type FixedFrame } from './fixedFrame'

/** A container whose controls the ring glides between. Nearest one wins; both ends must share it. */
export const GLIDE_REGION = [
	'[data-focus-glide]',
	'[data-slot="toggle-group"]',
	'[data-slot="tabs-list"]',
	'[role="tablist"]',
	'[role="radiogroup"]',
	'[role="toolbar"]',
	'[role="menu"]',
	'[role="listbox"]',
].join(', ')

/** Rows whose highlight is a fill (menu items, options): the ring jumps with the fill, never glides. */
export const FILLED_ROW = '[role^="menuitem"], [role="option"]'

/** Set on the control whose outline is hidden while the stand-in travels to it. */
export const GLIDING_ATTR = 'data-focus-gliding'

/** The stand-in layer's attribute. */
export const GLIDE_LAYER_ATTR = 'data-focus-glide-layer'

/** How long after a navigation key a focus change counts as the keyboard's. */
export const KEY_WINDOW_MS = 250

/** The farthest apart (layout px, gap between the two rings) two controls may be to glide. */
export const NEAR_PX = 200

const NAV_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'])

const TEXT_FIELD = 'textarea, [contenteditable]:not([contenteditable="false"]), input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="color"], [type="file"])'

const CSS = `
[${GLIDING_ATTR}]:focus-visible, .parasol-focus-within[${GLIDING_ATTR}]:has(:focus-visible) { outline-color: transparent !important; }
[${GLIDE_LAYER_ATTR}] { position: fixed; left: 0; top: 0; width: 0; height: 0; margin: 0; padding: 0; border: 0; pointer-events: none; z-index: 2147483647; }
[${GLIDE_LAYER_ATTR}] > span { position: absolute; left: 0; top: 0; box-sizing: border-box; transform-origin: 0 0; will-change: transform; }
`

/** A box in layout px, in the stand-in layer's frame. */
export type Box = { x: number; y: number; w: number; h: number }

/** The stand-in's look: stroke width and outer corner radius (layout px), colour. */
export type RingLook = { stroke: number; radius: number; color: string }

/** A focused control's ring as it was drawn: how far it reaches outside the element (layout px,
 * negative when drawn inside), its stroke and the element's corner radius. */
type RingStyle = { reach: number; stroke: number; radius: number; color: string }

const sheets = new WeakMap<Window, CSSStyleSheet>()
const styled = new WeakSet<Document | ShadowRoot>()

function adoptStyles(scope: Document | ShadowRoot) {
	if (styled.has(scope) || !('adoptedStyleSheets' in scope)) return
	const view = (scope instanceof Document ? scope : scope.ownerDocument).defaultView
	if (!view) return
	let sheet = sheets.get(view)
	if (!sheet) {
		sheet = new view.CSSStyleSheet()
		sheet.replaceSync(CSS)
		sheets.set(view, sheet)
	}
	scope.adoptedStyleSheets = [...scope.adoptedStyleSheets, sheet]
	styled.add(scope)
}

const ms = (value: string) => {
	const n = parseFloat(value)
	return Number.isFinite(n) ? (value.trim().endsWith('ms') ? n : n * 1000) : 0
}

/** The element that draws the ring for a focused element (a `.parasol-focus-within` wrapper or itself). */
export function ringHost(focused: Element): HTMLElement | null {
	const wrapper = focused.closest('.parasol-focus-within')
	if (wrapper instanceof HTMLElement) return wrapper
	return focused instanceof HTMLElement ? focused : null
}

/** The ring an element draws right now, or null when it draws none. */
export function ringStyleOf(el: HTMLElement, view: Window): RingStyle | null {
	const s = view.getComputedStyle(el)
	if (s.outlineStyle === 'none') return null
	const stroke = parseFloat(s.outlineWidth) || 0
	if (stroke <= 0) return null
	// The token, not outline-color: the ring fades in (parasol-focus-in), so right after focus its
	// colour is still transparent, and a gliding control's outline is hidden on purpose.
	const color = s.getPropertyValue('--parasol-focus-ring-color').trim() || s.outlineColor
	return { reach: stroke + (parseFloat(s.outlineOffset) || 0), stroke, radius: parseFloat(s.borderTopLeftRadius) || 0, color }
}

/** The nearest scroll container (overflow auto or scroll) above `el`, or null. A box that only
 * clips (a value cell's overflow: hidden) isn't one: focus-fit keeps both rings inside it. */
export function scrollerOf(el: Element, view: Window): HTMLElement | null {
	for (let node = el.parentElement; node; node = node.parentElement) {
		const s = view.getComputedStyle(node)
		if (/(auto|scroll)/.test(`${s.overflowX} ${s.overflowY}`)) return node
	}
	return null
}

/** The ring's outer box on screen: the element's rect grown by `reach` layout px (× the scale). */
export function ringRect(el: Element, reach: number, scale: number): DOMRect {
	const r = el.getBoundingClientRect()
	const d = reach * scale
	return new DOMRect(r.left - d, r.top - d, r.width + 2 * d, r.height + 2 * d)
}

/** A screen rect in the layer's frame (layout px). */
export function toBox(frame: FixedFrame, rect: DOMRect): Box {
	const { left, top } = toFixedFrame(frame, { left: rect.left, top: rect.top })
	return { x: left, y: top, w: rect.width / frame.scale, h: rect.height / frame.scale }
}

/** The gap between two boxes (0 when they touch or overlap). */
export function gapBetween(a: Box, b: Box): number {
	const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w))
	const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h))
	return Math.hypot(dx, dy)
}

const inside = (r: DOMRect, outer: DOMRect) =>
	r.left >= outer.left - 0.5 && r.top >= outer.top - 0.5 && r.right <= outer.right + 0.5 && r.bottom <= outer.bottom + 0.5

/** The corner size of a ring: big enough for its radius and its stroke. */
export const cornerOf = (look: RingLook, box: Box) => Math.min(Math.max(look.radius, look.stroke), box.w / 2, box.h / 2)

/**
 * The eight pieces' transforms for a ring at `box` with corner size `c` and stroke `t`, in the
 * order the layer holds them: corners top-left, top-right, bottom-left, bottom-right, then the
 * top, bottom, left and right sides (1px long, stretched along their length).
 */
export function pieceTransforms(box: Box, c: number, t: number): string[] {
	const { x, y, w, h } = box
	const across = Math.max(0, w - 2 * c)
	const down = Math.max(0, h - 2 * c)
	const at = (px: number, py: number) => `translate(${px}px, ${py}px)`
	return [
		at(x, y),
		at(x + w - c, y),
		at(x, y + h - c),
		at(x + w - c, y + h - c),
		`${at(x + c, y)} scale(${across}, 1)`,
		`${at(x + c, y + h - t)} scale(${across}, 1)`,
		`${at(x, y + c)} scale(1, ${down})`,
		`${at(x + w - t, y + c)} scale(1, ${down})`,
	]
}

/** Dresses the eight pieces for a ring of `look` with corner size `c`. */
function dress(pieces: HTMLElement[], look: RingLook, c: number) {
	const { stroke: t, radius: r, color } = look
	const line = `${t}px solid ${color}`
	const corners: [string, string, string][] = [
		['borderTop', 'borderLeft', 'borderTopLeftRadius'],
		['borderTop', 'borderRight', 'borderTopRightRadius'],
		['borderBottom', 'borderLeft', 'borderBottomLeftRadius'],
		['borderBottom', 'borderRight', 'borderBottomRightRadius'],
	]
	corners.forEach(([a, b, round], i) => {
		const p = pieces[i]!
		p.style.cssText = `width:${c}px;height:${c}px`
		;(p.style as unknown as Record<string, string>)[a] = line
		;(p.style as unknown as Record<string, string>)[b] = line
		;(p.style as unknown as Record<string, string>)[round] = `${Math.min(r, c)}px`
	})
	pieces[4]!.style.cssText = pieces[5]!.style.cssText = `width:1px;height:${t}px;background:${color}`
	pieces[6]!.style.cssText = pieces[7]!.style.cssText = `width:${t}px;height:1px;background:${color}`
}

/** The box the stand-in shows right now, read back from its top and left sides mid-motion. */
function boxOnScreen(pieces: HTMLElement[], c: number, view: Window): Box | null {
	const parse = (el: HTMLElement) => {
		const m = view.getComputedStyle(el).transform
		const v = /matrix\(([^)]+)\)/.exec(m)?.[1]?.split(',').map(Number)
		return v && v.length === 6 && v.every(Number.isFinite) ? v : null
	}
	const top = parse(pieces[4]!)
	const left = parse(pieces[6]!)
	if (!top || !left) return null
	return { x: top[4]! - c, y: top[5]!, w: top[0]! + 2 * c, h: left[3]! + 2 * c }
}

export type FocusGlideOptions = {
	/** Whether the flourish is on right now (read on every focus change). */
	enabled?: () => boolean
}

const installed = new WeakMap<Document, () => void>()

/** Glide the focus ring in `doc` from now on. Safe to call twice. Returns an uninstaller. */
export function installFocusGlide(doc: Document = document, options: FocusGlideOptions = {}): () => void {
	const existing = installed.get(doc)
	if (existing) return existing
	const view = doc.defaultView
	if (!view) return () => {}
	const enabled = options.enabled ?? (() => true)
	const reduced = view.matchMedia?.('(prefers-reduced-motion: reduce)')
	const forced = view.matchMedia?.('(forced-colors: active)')

	let keyAt = -Infinity
	/** The focused control and its ring as drawn, for the next glide's start. */
	let last: { el: HTMLElement; ring: RingStyle } | null = null
	/** The glide in flight. */
	let glide: { layer: HTMLElement; pieces: HTMLElement[]; c: number; target: HTMLElement; frame: FixedFrame; running: Animation[] } | null = null

	const now = () => view.performance.now()

	function stop() {
		if (!glide) return
		for (const a of glide.running) a.cancel()
		glide.target.removeAttribute(GLIDING_ATTR)
		glide.layer.remove()
		glide = null
	}

	const onKeyDown = (event: KeyboardEvent) => {
		if (!NAV_KEYS.has(event.key) || event.metaKey || event.ctrlKey || event.altKey) return
		keyAt = now()
	}
	const onPointer = () => {
		keyAt = -Infinity
	}

	/** The layer's parent: the scaled card, the floating layer, or the document's own root. */
	function layerParent(el: HTMLElement): HTMLElement | ShadowRoot {
		const host = el.closest<HTMLElement>('.parasol-popup-scale, [data-parasol-floating-layer]')
		if (host) return host
		const root = el.getRootNode()
		return root instanceof ShadowRoot ? root : doc.body
	}

	function tryGlide(from: { el: HTMLElement; ring: RingStyle }, host: HTMLElement, focused: Element): boolean {
		if (!enabled() || reduced?.matches || forced?.matches) return false
		if (now() - keyAt > KEY_WINDOW_MS) return false
		if (!from.el.isConnected || from.el === host) return false
		if (!focused.matches(':focus-visible') || focused.matches(TEXT_FIELD)) return false
		if (host.matches(FILLED_ROW)) return false
		const region = host.closest(GLIDE_REGION)
		if (!region || from.el.closest(GLIDE_REGION) !== region) return false
		if (host.closest('[data-pointer-idle="scroll"]')) return false
		const scroller = scrollerOf(host, view!)
		if (scrollerOf(from.el, view!) !== scroller) return false
		const ring = ringStyleOf(host, view!)
		if (!ring) return false

		const style = view!.getComputedStyle(host)
		const duration = ms(style.getPropertyValue('--parasol-duration-fast'))
		if (duration <= 0) return false
		const easing = style.getPropertyValue('--parasol-ease-standard').trim() || 'cubic-bezier(0.4, 0, 0.2, 1)'

		const parent = layerParent(host)
		const frame = fixedFrameOf(parent instanceof ShadowRoot ? parent.host : parent)
		const scale = frame.scale || 1
		const fromRect = ringRect(from.el, from.ring.reach, scale)
		const toRect = ringRect(host, ring.reach, scale)
		if (!fromRect.width || !toRect.width) return false
		if (scroller) {
			const view_ = scroller.getBoundingClientRect()
			if (!inside(fromRect, view_) || !inside(toRect, view_)) return false
		}
		const to = toBox(frame, toRect)
		// Mid-glide, start from where the stand-in is now; otherwise from the old control's ring.
		const start = (glide && glide.frame.scale === frame.scale && boxOnScreen(glide.pieces, glide.c, view!)) || toBox(frame, fromRect)
		if (gapBetween(start, to) > NEAR_PX) return false

		stop()
		const look: RingLook = { stroke: ring.stroke, radius: Math.max(0, ring.radius + ring.reach), color: ring.color }
		const c = cornerOf(look, to)
		adoptStyles(parent instanceof ShadowRoot ? parent : doc)
		const layer = doc.createElement('div')
		layer.setAttribute(GLIDE_LAYER_ATTR, '')
		layer.setAttribute('aria-hidden', 'true')
		const pieces = Array.from({ length: 8 }, () => layer.appendChild(doc.createElement('span')))
		dress(pieces, look, c)
		const ends = pieceTransforms(to, c, look.stroke)
		const begins = pieceTransforms(start, c, look.stroke)
		pieces.forEach((p, i) => (p.style.transform = ends[i]!))
		parent.appendChild(layer)
		host.setAttribute(GLIDING_ATTR, '')
		const running = pieces.map((p, i) => p.animate([{ transform: begins[i] }, { transform: ends[i] }], { duration, easing }))
		const current = { layer, pieces, c, target: host, frame, running }
		glide = current
		running[0]!.finished.then(
			() => {
				if (glide === current) stop()
			},
			() => {},
		)
		return true
	}

	const onFocusIn = (event: FocusEvent) => {
		const focused = event.target
		if (!(focused instanceof Element)) return
		const host = ringHost(focused)
		const from = last
		let glided = false
		if (host && from) {
			try {
				glided = tryGlide(from, host, focused)
			} catch {
				glided = false
			}
		}
		if (!glided) stop()
		const ring = host && focused.matches(':focus-visible') ? ringStyleOf(host, view) : null
		last = host && ring ? { el: host, ring } : null
	}
	const onFocusOut = (event: FocusEvent) => {
		// Focus leaving for nowhere (or another document) ends a glide; a move to another control
		// is handled by its focusin.
		if (!event.relatedTarget) stop()
	}

	doc.addEventListener('keydown', onKeyDown, true)
	doc.addEventListener('pointerdown', onPointer, true)
	doc.addEventListener('pointermove', onPointer, true)
	doc.addEventListener('wheel', onPointer, { capture: true, passive: true })
	doc.addEventListener('focusin', onFocusIn, true)
	doc.addEventListener('focusout', onFocusOut, true)
	const uninstall = () => {
		stop()
		doc.removeEventListener('keydown', onKeyDown, true)
		doc.removeEventListener('pointerdown', onPointer, true)
		doc.removeEventListener('pointermove', onPointer, true)
		doc.removeEventListener('wheel', onPointer, true)
		doc.removeEventListener('focusin', onFocusIn, true)
		doc.removeEventListener('focusout', onFocusOut, true)
		installed.delete(doc)
	}
	installed.set(doc, uninstall)
	return uninstall
}
