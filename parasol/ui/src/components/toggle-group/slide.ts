/**
 * Sliding tab pill (the `sliding-tabs` flourish, packages/ui/flourishes/sliding-tabs.json),
 * and the motion of tabs that change width when chosen (only the open tab shows its name).
 * toggle-group.svelte calls `slidePill` while `flag('sliding-tabs')` is on; tabs-list.svelte always
 * calls it, with the pill only under the flag.
 *
 * - The pill is the chosen item's fill (design rule 6): it copies that item's background (a
 *   tactility skin's gradient included), shadow and corners, and the item's own fill is hidden while the pill is there. So a caller's own
 *   chosen look (the kit's tint-active fill; a tactility skin) carries over unchanged.
 * - A change of choice reads as one motion, compositor-only (design rules, motion; no width, left
 *   or top is animated). When the change lands, the old `data-state`s are put back for a moment to
 *   measure where everything was, then:
 *   - a tab name that closes (the kind's `label`, `[data-tab-label]` for tabs) is held at its old
 *     width, with a matching negative end margin so the layout is already final, and clipped shut
 *     from its end; one that opens is clipped open from its start. The tab's start edge stays put;
 *   - every item, and whatever follows the group (reveal.ts `followers`), slides from where it was
 *     to its new place (FLIP, `translate`), so a group pinned at its end edge doesn't jump;
 *   - the pill is laid out once over the old and new boxes together and a clip-path moves its edges
 *     from the old box to the new one, so it stretches out of the edge it shares with the old choice
 *     instead of a full-size pill sliding in, and its corners are never scaled.
 *   All of it runs on --parasol-spring-snappy over --parasol-spring-snappy-duration (while tactility is on,
 *   the theme's --parasol-tact-spring, Aqua's jelly; 0 under reduced
 *   motion, tokens.css, and so under Disable animations). Under reduced motion nothing moves and
 *   the pill fades in at its new place over --parasol-duration-fade.
 * - Positions are layout pixels; screen rects are divided by the popup card's scale (flip.ts).
 * - Only a change of choice moves; first paint, resizes and new items place it without motion.
 */
import { layoutScale } from '../../motion/flip'
import { followers } from '../../motion/reveal'

export type PillKind = {
	/** Selector for the group's items, relative to the group. */
	item: string
	/** The attribute value the chosen item carries. */
	on: string
	/** The pill's data-slot. */
	slot: string
	/** Copy the chosen item's border too, and hide the item's own. */
	border?: boolean
	/** The part of an item, relative to it, that is open only on the chosen item (a tab's name). */
	label?: string
	/** Where the chosen item's shadow is: Tailwind's `--tw-shadow` (the kit), or plain `box-shadow`. */
	shadow?: 'tw' | 'box'
}

export const TOGGLE_PILL: PillKind = {
	item: ':scope > [data-slot="toggle-group-item"]',
	on: '[data-state="on"]',
	slot: 'toggle-group-pill',
}

/** The desktop SegmentedControl (desktop/SegmentedControl.svelte): its own CSS, the tint-active fill. */
export const SEGMENTED_PILL: PillKind = {
	item: ':scope > .parasol-seg-item',
	on: '[data-state="on"]',
	slot: 'segmented-pill',
	shadow: 'box',
}

/** The ⋯ menu's segmented switcher (ContextMenu.svelte): menu items carrying `data-segment`. */
export const MENU_SEGMENTED_PILL: PillKind = {
	item: ':scope > [data-segment]',
	on: '[data-state="on"]',
	slot: 'segmented-pill',
	shadow: 'tw',
}

export const TABS_PILL: PillKind = {
	item: ':scope > [data-slot="tabs-trigger"]',
	on: '[data-state="active"]',
	slot: 'tabs-pill',
	border: true,
	label: ':scope > [data-tab-label]',
}

const NO_SHADOW = /^\s*(none|0 0 #0000)?\s*$/

const CSS = `
[data-sliding-pill] { position: relative; isolation: isolate; }
[data-sliding-pill] > [data-slot="toggle-group-item"], [data-sliding-pill] > [data-slot="tabs-trigger"] { position: relative; }
[data-sliding-pill] > [data-slot="toggle-group-item"][data-state="on"] { background-color: transparent; --tw-shadow: 0 0 #0000; }
[data-sliding-pill] > [data-slot="tabs-trigger"][data-state="active"] { background-color: transparent !important; border-color: transparent !important; box-shadow: none !important; }
[data-sliding-pill] > .parasol-seg-item { position: relative; }
[data-sliding-pill] > .parasol-seg-item[data-state="on"] { background: transparent !important; box-shadow: none !important; }
[data-sliding-pill] > [data-segment] { position: relative; }
[data-sliding-pill] > [data-segment][data-state="on"] { background: transparent !important; box-shadow: none !important; }
[data-sliding-pill] > [data-sliding-layer] { position: absolute; left: 0; top: 0; z-index: -1; pointer-events: none; }
`

let sheet: CSSStyleSheet | undefined
const styled = new WeakSet<Document | ShadowRoot>()

/** The pill's rules, once per document or shadow root (no CSS ships with the flag off). */
function adoptStyles(root: HTMLElement) {
	const scope = root.getRootNode() as Document | ShadowRoot
	if (!('adoptedStyleSheets' in scope) || styled.has(scope)) return
	const view = root.ownerDocument.defaultView ?? window
	sheet ??= new view.CSSStyleSheet()
	if (!sheet.cssRules.length) sheet.replaceSync(CSS)
	scope.adoptedStyleSheets = [...scope.adoptedStyleSheets, sheet]
	styled.add(scope)
}

const ms = (value: string) => {
	const n = parseFloat(value)
	return Number.isFinite(n) ? (value.trim().endsWith('ms') ? n : n * 1000) : 0
}

type Box = { x: number; y: number; w: number; h: number }
/** top, right, bottom, left */
type Inset = [number, number, number, number]

/** The px insets of an `inset(...)` clip-path (negative ones as 0), or null for none. */
function parseInset(value: string): Inset | null {
	const m = /^\s*inset\(([^)]*)\)/.exec(value)
	if (!m) return null
	const [t = 0, r = t, b = t, l = r] = m[1]!.split(/\s+round\s+/)[0]!.trim().split(/\s+/).map((v) => Math.max(0, parseFloat(v) || 0))
	return [t, r, b, l]
}

/** Room for a shadow at a clip edge that does not move. */
const SHADOW_ROOM = 16

/**
 * The pill's clip for a sideways move, as a path over the union box `u`: top and bottom stand
 * `room` out for the shadow, a fixed end too, and a moving end follows the pill's own rounded
 * corners (radius `r`), so it stays round mid-slide. Same commands for every inset, so it animates.
 */
export function slideClip(s: Inset, fixed: boolean[], u: { w: number; h: number }, r: number, room: number): string {
	const n = (v: number) => Math.round(v * 100) / 100
	const h = u.h
	const L = fixed[3] ? -room : s[3]!
	const R = u.w - (fixed[1] ? -room : s[1]!)
	const right = fixed[1] ? `L ${n(R)} ${-room} L ${n(R)} ${n(h + room)}` : `L ${n(R - r)} ${-room} L ${n(R - r)} 0 A ${n(r)} ${n(r)} 0 0 1 ${n(R)} ${n(r)} L ${n(R)} ${n(h - r)} A ${n(r)} ${n(r)} 0 0 1 ${n(R - r)} ${n(h)} L ${n(R - r)} ${n(h + room)}`
	const left = fixed[3] ? `L ${n(L)} ${n(h + room)} L ${n(L)} ${-room}` : `L ${n(L + r)} ${n(h + room)} L ${n(L + r)} ${n(h)} A ${n(r)} ${n(r)} 0 0 1 ${n(L)} ${n(h - r)} L ${n(L)} ${n(r)} A ${n(r)} ${n(r)} 0 0 1 ${n(L + r)} 0 L ${n(L + r)} ${-room}`
	const start = fixed[3] ? `M ${n(L)} ${-room}` : `M ${n(L + r)} ${-room}`
	return `path('${start} ${right} ${left} Z')`
}

/**
 * Starts the pill and the tab motion on `root` (the group or tab list element); returns the
 * cleanup. `pill: false` keeps the motion of the items without a pill (tabs with the flag off).
 */
export function slidePill(root: HTMLElement, kind: PillKind = TOGGLE_PILL, options: { pill?: boolean } = {}): () => void {
	const ITEM = kind.item
	const ON = kind.on
	const view = root.ownerDocument.defaultView ?? window
	const reduced = view.matchMedia('(prefers-reduced-motion: reduce)')
	let pill: HTMLElement | null = null
	if (options.pill !== false) {
		adoptStyles(root)
		pill = root.ownerDocument.createElement('span')
		pill.dataset.slot = kind.slot
		pill.setAttribute('aria-hidden', 'true')
		pill.setAttribute('data-sliding-layer', '')
		pill.style.opacity = '0'
		pill.style.boxSizing = 'border-box'
		root.prepend(pill)
		root.setAttribute('data-sliding-pill', '')
	}
	let shown: HTMLElement | null = null
	let running: Animation[] = []
	let releases: (() => void)[] = []
	let layout = ''

	const items = () => [...root.querySelectorAll<HTMLElement>(ITEM)]
	const activeItem = () => root.querySelector<HTMLElement>(`${ITEM}${ON}`)
	const labelOf = (item: HTMLElement) => (kind.label ? item.querySelector<HTMLElement>(kind.label) : null)
	const boxOf = (el: HTMLElement): Box => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })
	/** The items' layout, to tell a real resize from the motion's own. */
	const layoutKey = () => [root.offsetWidth, root.offsetHeight, ...items().map((i) => Object.values(boxOf(i)).join(','))].join(' ')

	/** The chosen item's own fill, read with the pill's override lifted for a moment. */
	function lookOf(item: HTMLElement) {
		const transition = item.style.transition
		item.style.transition = 'none'
		root.removeAttribute('data-sliding-pill')
		const style = view.getComputedStyle(item)
		const shadow = kind.shadow === 'box' ? style.boxShadow : style.getPropertyValue('--tw-shadow')
		const look = {
			background: style.backgroundColor,
			image: style.backgroundImage,
			shadow: NO_SHADOW.test(shadow) ? 'none' : shadow,
			radius: style.borderRadius,
			border: kind.border && parseFloat(style.borderTopWidth) > 0 ? `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}` : 'none',
		}
		root.setAttribute('data-sliding-pill', '')
		void item.offsetWidth
		item.style.transition = transition
		return look
	}

	function dress(p: HTMLElement, item: HTMLElement) {
		const look = lookOf(item)
		p.style.background = look.background
		p.style.backgroundImage = look.image
		p.style.boxShadow = look.shadow
		p.style.borderRadius = look.radius
		p.style.border = look.border
		return look
	}

	function setPill(p: HTMLElement, box: Box) {
		p.style.translate = `${box.x}px ${box.y}px`
		p.style.width = `${box.w}px`
		p.style.height = `${box.h}px`
	}

	/** Where the pill shows on screen right now, mid-motion included (its box less its clip). */
	function pillOnScreen(p: HTMLElement, k: number): DOMRect {
		const r = p.getBoundingClientRect()
		const [t, right, b, l] = parseInset(view.getComputedStyle(p).clipPath) ?? [0, 0, 0, 0]
		return new DOMRect(r.left + l * k, r.top + t * k, r.width - (l + right) * k, r.height - (t + b) * k)
	}

	/** How wide a label shows right now, in layout px (its width less a running clip). */
	function shownWidth(label: HTMLElement, k: number) {
		const clip = parseInset(view.getComputedStyle(label).clipPath)
		return label.getBoundingClientRect().width / k - (clip?.[1] ?? 0)
	}

	function stop() {
		for (const a of running) a.cancel()
		running = []
		for (const release of releases) release()
		releases = []
	}

	function timing() {
		const style = view.getComputedStyle(root)
		// While tactility is on, a theme's own spring (--parasol-tact-spring, the snappy one by default).
		const tact = root.ownerDocument.documentElement.dataset.parasolTact
		const spring = tact && tact !== 'off' ? '--parasol-tact-spring' : '--parasol-spring-snappy'
		return {
			duration: ms(style.getPropertyValue(`${spring}-duration`)),
			easing: style.getPropertyValue(spring).trim() || 'ease-out',
			fade: ms(style.getPropertyValue('--parasol-duration-fade')),
		}
	}

	/** Places the pill on the chosen item without motion (a fade under reduced motion). */
	function place(fade = false) {
		stop()
		const active = activeItem()
		if (pill) {
			if (!active) pill.style.opacity = '0'
			else {
				dress(pill, active)
				pill.style.clipPath = ''
				setPill(pill, boxOf(active))
				pill.style.opacity = '1'
				const { fade: duration } = timing()
				if (fade && duration > 0) running.push(pill.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: 'linear' }))
			}
		}
		shown = active
		layout = layoutKey()
	}

	/** A change of choice, as one motion (see the top of the file). */
	function move(flips: MutationRecord[], active: HTMLElement, duration: number, easing: string) {
		const k = layoutScale(root)
		const list = items()
		const movers = [...list, ...followers(root)]
		const options = { duration, easing }

		// Where everything is on screen, with the old states put back for a moment.
		const now = flips.map((r) => [r.target as HTMLElement, (r.target as HTMLElement).getAttribute('data-state')] as const)
		const setState = (el: HTMLElement, value: string | null) => (value === null ? el.removeAttribute('data-state') : el.setAttribute('data-state', value))
		for (const r of [...flips].reverse()) setState(r.target as HTMLElement, r.oldValue)
		const before = new Map(movers.map((el) => [el, el.getBoundingClientRect()]))
		const labels = new Map<HTMLElement, { item: HTMLElement; from: number }>()
		for (const item of list) {
			const label = labelOf(item)
			if (label) labels.set(label, { item, from: shownWidth(label, k) })
		}
		const pillFrom = pill && shown ? pillOnScreen(pill, k) : null
		for (const [el, value] of now) setState(el, value)
		stop()

		// Names: a closing one is held at its old width and clipped shut. A tab whose name opens is
		// clipped open from its start edge, its own fill (with the pill off) included.
		for (const [label, { item, from }] of labels) {
			const to = label.getBoundingClientRect().width / k
			const delta = to - from
			if (Math.abs(delta) < 0.5) continue
			if (delta > 0) {
				running.push(item.animate([{ clipPath: `inset(0 ${delta}px 0 0)` }, { clipPath: 'inset(0 0 0 0)' }], options))
				continue
			}
			const { width, marginRight } = label.style
			label.style.width = `${from}px`
			label.style.marginRight = `calc(${marginRight || '0px'} + ${delta}px)`
			let held = true
			const release = () => {
				if (!held) return
				held = false
				label.style.width = width
				label.style.marginRight = marginRight
			}
			releases.push(release)
			const shut = label.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: `inset(0 ${-delta}px 0 0)` }], options)
			shut.finished.then(release, () => {})
			running.push(shut)
		}

		// Everything that moved slides from where it was.
		for (const el of movers) {
			const a = before.get(el)!
			const b = el.getBoundingClientRect()
			const dx = (a.left - b.left) / k
			const dy = (a.top - b.top) / k
			if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
			running.push(el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], options))
		}

		// The pill: laid out over the old and new boxes, its clip moving from one to the other.
		if (pill) {
			const p = pill
			const look = dress(p, active)
			const to = boxOf(active)
			p.style.clipPath = ''
			setPill(p, to)
			p.style.opacity = '1'
			if (pillFrom) {
				const origin = root.getBoundingClientRect()
				const from: Box = {
					x: (pillFrom.left - origin.left) / k - root.clientLeft,
					y: (pillFrom.top - origin.top) / k - root.clientTop,
					w: pillFrom.width / k,
					h: pillFrom.height / k,
				}
				const x = Math.min(from.x, to.x)
				const y = Math.min(from.y, to.y)
				const u: Box = { x, y, w: Math.max(from.x + from.w, to.x + to.w) - x, h: Math.max(from.y + from.h, to.y + to.h) - y }
				const sides = (b: Box): Inset => [b.y - u.y, u.x + u.w - b.x - b.w, u.y + u.h - b.y - b.h, b.x - u.x]
				const start = sides(from)
				const end = sides(to)
				// A side that stays on the union's edge clears room for the shadow.
				const room = look.shadow === 'none' ? 0 : SHADOW_ROOM
				const fixed = start.map((v, i) => Math.abs(v) < 0.5 && Math.abs(end[i]!) < 0.5)
				// A side left out for the shadow puts the inset's rounded corners outside the pill, so a
				// moving end would cut square; a sideways move (top and bottom fixed) draws the
				// clip as a path instead, round at the moving ends.
				const r = Math.min(parseFloat(look.radius) || 0, u.h / 2, Math.min(from.w, to.w) / 2)
				const sideways = room > 0 && r > 0 && fixed[0] && fixed[2]
				const clip = (s: Inset) => (sideways ? slideClip(s, fixed, u, r, room) : `inset(${s.map((v, i) => `${fixed[i] ? -room : v}px`).join(' ')} round ${look.radius})`)
				setPill(p, u)
				const grow = p.animate([{ clipPath: clip(start) }, { clipPath: clip(end) }], options)
				grow.finished.then(() => {
					if (shown === active) setPill(p, to)
				}, () => {})
				running.push(grow)
			}
		}
		shown = active
		layout = layoutKey()
	}

	place()
	const resized = new ResizeObserver(() => {
		// A real size change places the pill without motion; the motion's own holds keep the layout.
		if (layoutKey() !== layout) place()
	})
	const ours = (n: Node) => n === pill
	const observeItems = () => {
		resized.disconnect()
		resized.observe(root)
		for (const item of items()) resized.observe(item)
	}
	observeItems()
	const changes = new MutationObserver((records) => {
		// Items come and go in the group itself; nodes added inside an item (a tooltip) don't count.
		const structural = records.some((r) => r.type === 'childList' && r.target === root && [...r.addedNodes, ...r.removedNodes].some((n) => !ours(n)))
		if (structural) observeItems()
		else if (records.every((r) => r.type === 'childList')) return
		const active = activeItem()
		if (active === shown) {
			if (structural) place()
			return
		}
		const list = new Set(items())
		const flips = records.filter((r) => r.type === 'attributes' && list.has(r.target as HTMLElement) && r.oldValue !== (r.target as HTMLElement).getAttribute('data-state'))
		const { duration, easing } = timing()
		if (structural || !active || !shown?.isConnected || !flips.length || duration <= 0 || reduced.matches) place(!!active && !!shown && reduced.matches)
		else move(flips, active, duration, easing)
		// The states put back for measuring are not changes.
		changes.takeRecords()
	})
	changes.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'], attributeOldValue: true })
	// The pill holds the chosen item's fill as an inline colour, so a theme switch or preview while
	// it shows (a root class on <html>, a mode class on a container) dresses it again; else it keeps
	// the old theme's colour (Yang's white pill over a dark theme's menu, 2026-11-04).
	// Only when the theme really changed: a class like `parasol-dragging` on <html> (every row drop) would
	// otherwise lift the pill's override and force two style passes over the whole page, which on a
	// 1,000-row table was most of a drop's delay. Checked at the next frame, when the style pass is
	// due anyway, by the colours the pill copies from.
	const themeKey = () => {
		const style = view.getComputedStyle(root)
		const tokens = ['--background', '--foreground', '--muted', '--primary', '--accent', '--parasol-tact-spring', 'color-scheme'].map((p) => style.getPropertyValue(p))
		return [...tokens, root.ownerDocument.documentElement.dataset.parasolTact ?? ''].join('|')
	}
	let key = themeKey()
	let pending = 0
	const themed = new MutationObserver(() => {
		if (pending) return
		pending = view.requestAnimationFrame(() => {
			pending = 0
			const next = themeKey()
			if (next === key) return
			key = next
			const active = activeItem()
			if (pill && active) dress(pill, active)
		})
	})
	for (let el = root.parentElement; el; el = el.parentElement) themed.observe(el, { attributes: true, attributeFilter: ['class', 'data-theme'] })

	return () => {
		stop()
		if (pending) view.cancelAnimationFrame(pending)
		themed.disconnect()
		changes.disconnect()
		resized.disconnect()
		pill?.remove()
		root.removeAttribute('data-sliding-pill')
	}
}
