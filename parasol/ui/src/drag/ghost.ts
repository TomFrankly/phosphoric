/**
 * The picture that follows the pointer while something is dragged: copies of what's held (a row,
 * a column's cells, a card, a list item), lifted with a shadow, and a count when it's several.
 * The held thing stays in place, dimmed (`LIFTED`), and a drop line shows where it lands.
 *
 *   const g = liftGhost(els, e, { axis: 'y' })   // on drag start
 *   g.move(ev)                                    // on every move
 *   g.drop(() => landed)                          // on release: settles onto where it landed
 *
 * Over something small that a drop goes inside, marked `data-drop-inside` (a sidebar folder), the
 * ghost steps clear of it, so what's aimed at can be read.
 *
 * With lift and settle on (flourish 26, `flourishes/drag-lift.css`) the ghost grows a touch and
 * tilts as it's picked up, and on release springs onto where the held thing landed (or back where
 * it started, after Esc). Its CSS holds the timing: under reduced motion, or with the piece off,
 * the settle takes no time and the ghost goes at once.
 */
import './drag.css'
import { fixedFrameOf, toFixedFrame } from '../fixedFrame'

export type GhostOptions = {
	/** Only follow the pointer along this axis (rows move up and down, columns sideways). */
	axis?: 'x' | 'y'
	/** How many things are held, when it's more than the copies show. */
	count?: number
	/** Clip the copy to this box: the visible part of a wide row, or of a long column between a table's sticky header and footer. */
	clip?: DOMRect
	/** Stack the copies in a column (a column's cells) rather than overlaying them. */
	stack?: boolean
	/** Attributes to take off the copy, so the app's own lookups (`[data-id]`, …) never find the ghost. `id` and `data-testid` always go. */
	strip?: string[]
}

/**
 * Where a released ghost settles: `'start'` (back where it was picked up: a cancel, or a drop
 * that moves nothing), or the held thing in its new place, looked up a frame after release, once
 * the app has moved it. Nothing found (or nothing given): it settles where it is.
 */
export type Landing = 'start' | (() => Element | null | undefined)

export type Ghost = {
	/** Follow the pointer (call on every move). */
	move: (ev: PointerEvent) => void
	/** Take the ghost away (call on release), settling it onto `to` first when lift and settle is on. */
	drop: (to?: Landing) => void
}

/**
 * How a drag shows where the held thing will land, while the look is still being picked:
 * `'line'`, a line between the things it lands between (the default); `'gap'`, the
 * things after it slide apart to open a gap the size of what's held (Linear's and Notion's
 * boards; the views' lists and board columns); `'offset'`, the line, with the ghost hung off the
 * pointer and see-through, so the line under it shows.
 */
export type DropLook = 'line' | 'gap' | 'offset'

let current: DropLook = 'line'

/** Set how drags show where things land, for every drag on the page (see `DropLook`). */
export function setDropLook(next: DropLook) {
	current = next
}

/** How drags show where things land (`setDropLook`). */
export function dropLook(): DropLook {
	return current
}

export type DropLine = {
	/** Draw the line in this box, in viewport px. */
	show: (box: { x: number; y: number; w: number; h: number }) => void
	/** Hide it while the pointer is nowhere a drop can land. */
	hide: () => void
	/** Take it away (call on release). */
	remove: () => void
}

/** The class that dims what is held while its ghost is dragged: add it on drag start, remove it on release. */
export const LIFTED = 'parasol-lifted'

/** The gap (px) the ghost keeps from what it steps clear of. */
const CLEAR = 6

/** On the held thing in its new place while the ghost settles onto it, so only one shows. */
const LANDING = 'parasol-drag-landing'

/**
 * Lift a ghost of `els` under the pointer: a copy of the first (or of all, stacked, with
 * `stack`), with a count badge when several are held. It carries `data-testid="drag-ghost"`, and
 * the cursor is the grabbing hand everywhere until `drop()`.
 */
export function liftGhost(els: HTMLElement[], start: PointerEvent, opts: GhostOptions = {}): Ghost {
	const first = els[0]
	const box = first.getBoundingClientRect()
	const clip = opts.clip
	const held = opts.stack ? els : [first]
	// A stack (a column's cells) reaches down to its last cell.
	const bottom = Math.max(...held.map((el) => el.getBoundingClientRect().bottom))
	const left = clip ? Math.max(box.left, clip.left) : box.left
	const width = clip ? Math.min(box.right, clip.right) - left : box.width
	const top = clip ? Math.max(box.top, clip.top) : box.top
	const height = clip ? Math.max(0, Math.min(bottom, clip.bottom) - top) : null

	// Rects are viewport pixels; a transformed or contained ancestor of the shell is what a fixed
	// element is placed against then, so positions and sizes go into that frame's layout pixels.
	const host = hostOf(first)
	const frame = fixedFrameOf(host)
	const k = frame.scale
	const at = toFixedFrame(frame, { left, top })

	const ghost = document.createElement('div')
	ghost.className = 'parasol-drag-ghost'
	ghost.setAttribute('aria-hidden', 'true')
	ghost.dataset.testid = 'drag-ghost'
	if (opts.axis) ghost.dataset.axis = opts.axis
	if (current === 'offset') ghost.dataset.look = 'offset'
	const look = getComputedStyle(first)
	Object.assign(ghost.style, {
		// The held thing's own corners, so the shadow follows them. No fill of its own: only a
		// see-through row (a table's), or a stack with any see-through part (a column's body cells
		// under its opaque header), gets the page behind it, so it reads over what it passes.
		borderRadius: look.borderRadius,
		background: held.some((el) => see(getComputedStyle(el).backgroundColor)) ? 'var(--background)' : '',
		position: 'fixed',
		left: `${at.left}px`,
		top: `${at.top}px`,
		width: `${width / k}px`,
		...(height === null ? {} : { height: `${height / k}px` }),
		pointerEvents: 'none',
		zIndex: '1000',
		overflow: 'hidden',
	} satisfies Partial<CSSStyleDeclaration>)

	const strip = ['id', 'data-testid', ...(opts.strip ?? [])]
	const inner = document.createElement('div')
	inner.style.marginLeft = `${(box.left - left) / k}px`
	inner.style.marginTop = `${(box.top - top) / k}px`
	inner.style.width = `${box.width / k}px`
	for (const el of held) inner.appendChild(copyOf(el, strip))
	ghost.appendChild(inner)

	const count = opts.count ?? (opts.stack ? 1 : els.length)
	if (count > 1) {
		const badge = document.createElement('span')
		badge.className = 'parasol-drag-ghost-count'
		badge.textContent = String(count)
		ghost.appendChild(badge)
	}

	host.appendChild(ghost)
	keepLook(held, [...inner.children] as HTMLElement[])
	document.documentElement.classList.add('parasol-dragging')

	const x0 = start.clientX
	const y0 = start.clientY
	let raf = 0
	let last = start
	const place = () => {
		raf = 0
		const dx = opts.axis === 'y' ? 0 : last.clientX - x0
		const dy = opts.axis === 'x' ? 0 : last.clientY - y0
		ghost.style.transform = `translate(${dx / k}px, ${dy / k}px)`
		const by = clearOf(document.querySelector('[data-drop-inside]'), dx, dy)
		ghost.style.translate = by ? `${by.x / k}px ${by.y / k}px` : ''
		ghost.toggleAttribute('data-clear', !!by)
	}
	const size = { w: width, h: height ?? box.height }
	/** How far the ghost steps off what the drop goes inside: under it (over it at the window's foot), and past the pointer when it moves both ways. */
	const clearOf = (target: Element | null, dx: number, dy: number) => {
		const r = target?.getBoundingClientRect()
		// A card or a pane shows round the ghost.
		if (!r?.height || r.height > size.h * 2) return null
		const x = left + dx
		const y = top + dy
		if (x >= r.right || x + size.w <= r.left || y >= r.bottom || y + size.h <= r.top) return null
		const below = r.bottom + CLEAR
		const to = below + size.h > window.innerHeight ? r.top - CLEAR - size.h : below
		return { x: opts.axis === 'y' ? 0 : last.clientX + CLEAR * 2 - x, y: to - y }
	}

	return {
		move(ev: PointerEvent) {
			last = ev
			if (!raf) raf = requestAnimationFrame(place)
		},
		drop(to?: Landing) {
			cancelAnimationFrame(raf)
			document.documentElement.classList.remove('parasol-dragging')
			ghost.style.translate = ''
			ghost.removeAttribute('data-clear')
			ghost.classList.add('parasol-drag-settle')
			const ms = settleTime(ghost)
			if (!ms) return ghost.remove()
			// A frame on, the app has put what was held in its new place.
			requestAnimationFrame(() => {
				const el = typeof to === 'function' ? to() : null
				if (to === 'start') ghost.style.transform = 'translate(0px, 0px)'
				else if (el) {
					const r = el.getBoundingClientRect()
					const dx = opts.axis === 'y' ? 0 : r.left - box.left
					const dy = opts.axis === 'x' ? 0 : r.top - box.top
					ghost.style.transform = `translate(${dx / k}px, ${dy / k}px)`
					el.classList.add(LANDING)
				} else ghost.style.opacity = '0'
				setTimeout(() => {
					ghost.remove()
					el?.classList.remove(LANDING)
				}, ms)
			})
		},
	}
}

/**
 * The line that shows where a drop will land: a thin bar you place with `show()` as the pointer
 * moves. Pass what is dragged (`from`) so the line lands in the same shell. It carries
 * `data-testid="drop-line"` and stays hidden until the first `show()`. With `clip` (the scroller
 * the drop is in) the line is cut to its box, so it never draws over a pane beside it.
 */
export function dropLine(from: HTMLElement, clip?: HTMLElement | null): DropLine {
	const line = document.createElement('div')
	line.className = 'parasol-drop-line'
	line.setAttribute('aria-hidden', 'true')
	line.dataset.testid = 'drop-line'
	line.style.display = 'none'
	const host = hostOf(from)
	host.appendChild(line)
	return {
		show(box) {
			// Kept inside `clip`'s box, so a line for a row half scrolled out of view (behind a side
			// pane, say) ends where the row's visible part does.
			const c = clip?.getBoundingClientRect()
			// (A box with no width isn't laid out: nothing to cut to.)
			if (c?.width) {
				const x = Math.max(box.x, c.left)
				const w = Math.min(box.x + box.w, c.right) - x
				if (w <= 0) return void (line.style.display = 'none')
				box = { ...box, x, w }
			}
			// Viewport pixels in, the frame's layout pixels out (see liftGhost).
			const frame = fixedFrameOf(host)
			const k = frame.scale
			const at = toFixedFrame(frame, { left: box.x, top: box.y })
			Object.assign(line.style, { display: 'block', left: `${at.left}px`, top: `${at.top}px`, width: `${box.w / k}px`, height: `${box.h / k}px` })
		},
		hide() {
			line.style.display = 'none'
		},
		remove() {
			line.remove()
		},
	}
}

/** How long the ghost takes to settle: its longest transition once settling (0 with lift and settle off, or under reduced motion). */
function settleTime(el: HTMLElement) {
	const s = getComputedStyle(el)
	const ms = (v: string) => (v.trim().endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000) || 0
	const durations = (s.transitionDuration || '').split(',').map(ms)
	const delays = (s.transitionDelay || '').split(',').map(ms)
	return Math.max(0, ...durations.map((d, i) => d + (delays[i] ?? delays[0] ?? 0)))
}

/** A colour you can see through: none, or not fully opaque. */
function see(color: string) {
	if (!color || color === 'transparent') return true
	// rgba(r, g, b, a), or a / a in the newer forms (oklab(… / a), color(srgb … / a)).
	const a = color.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)(%?)\s*\)$/) ?? color.match(/\/\s*([\d.]+)(%?)\s*\)$/)
	if (!a) return false
	return parseFloat(a[1]) / (a[2] ? 100 : 1) < 1
}

/** Inside the app's shell so its tokens and density apply. */
function hostOf(el: HTMLElement) {
	return el.closest<HTMLElement>('.parasol-desktop') ?? document.body
}

/** What tells a copy that lost its look from one that kept it. */
const PROBE = ['background-color', 'background-image', 'color', 'border-top-color', 'border-left-width', 'border-left-color', 'border-top-left-radius', 'font-size', 'font-weight', 'padding-left', 'display']
/**
 * What makes a part look the way it does, for a copy that lost its look. Not every computed
 * property (reading ~400 of them for each part of a table row took 160ms): its box, fill, edges,
 * text and how it lays out what's inside. Not where it sits or how it moves (the ghost's own).
 */
const sides = (f: (s: string) => string) => ['top', 'right', 'bottom', 'left'].map(f)
const LOOK = [
	...['display', 'box-sizing', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'visibility'],
	...sides((s) => `padding-${s}`),
	...sides((s) => `border-${s}-width`),
	...sides((s) => `border-${s}-style`),
	...sides((s) => `border-${s}-color`),
	...['top-left', 'top-right', 'bottom-right', 'bottom-left'].map((c) => `border-${c}-radius`),
	...['background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'background-clip', 'box-shadow'],
	...['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant-numeric', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'text-decoration-line', 'white-space', 'text-overflow', 'overflow-x', 'overflow-y', 'vertical-align', '-webkit-line-clamp', '-webkit-box-orient'],
	...['flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'align-items', 'align-self', 'justify-content', 'row-gap', 'column-gap', 'order'],
	...['grid-template-columns', 'grid-template-rows', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end', 'grid-auto-flow'],
	...['object-fit', 'fill', 'stroke', 'filter'],
]
/**
 * The copies, out of their place, keep the look of what they copy. A part styled through an
 * ancestor (`.dv-cal .dv-cal-item`: a calendar event's tint and bar) loses that look in the ghost,
 * which hangs in the shell, outside its ancestors: when any part of a copy no longer looks like its
 * original, each part takes the values of its original's look (`LOOK`) that differ from its own. Every
 * value is read before any is written, so the styles are worked out once.
 */
function keepLook(from: HTMLElement[], to: HTMLElement[]) {
	const pairs: [Element, HTMLElement][] = []
	from.forEach((el, i) => {
		const c = to[i]
		if (!c) return
		const a = [el, ...el.querySelectorAll('*')]
		const b = [c, ...c.querySelectorAll<HTMLElement>('*')]
		if (a.length !== b.length) return pairs.push([el, c])
		a.forEach((x, j) => pairs.push([x, b[j]]))
	})
	const looks = pairs.map(([a, b]) => [getComputedStyle(a), getComputedStyle(b)] as const)
	if (!looks.some(([x, y]) => PROBE.some((p) => x.getPropertyValue(p) !== y.getPropertyValue(p)))) return
	const writes: [HTMLElement, string, string][] = []
	pairs.forEach(([, b], i) => {
		const [x, y] = looks[i]
		for (const p of LOOK) {
			if (b.style.getPropertyValue(p)) continue
			const v = x.getPropertyValue(p)
			if (v !== y.getPropertyValue(p)) writes.push([b, p, v])
		}
	})
	for (const [b, p, v] of writes) b.style.setProperty(p, v)
}

/** A copy that looks like the original out of its place: sticky cells and inline offsets let go. */
function copyOf(el: HTMLElement, strip: string[]) {
	const c = el.cloneNode(true) as HTMLElement
	for (const x of [c, ...c.querySelectorAll<HTMLElement>('*')]) {
		for (const name of strip) x.removeAttribute(name)
		if (x.style.left) x.style.left = ''
		// A copy never takes the pointer, so what's under the ghost is what elementFromPoint finds (a
		// ContextMenu.Trigger's child carries an inline pointer-events: auto).
		if (x.style.pointerEvents) x.style.pointerEvents = ''
		if (x.style.position === 'sticky' || getComputedStyle(el).position === 'sticky') x.style.position = 'relative'
	}
	c.classList.remove(LIFTED)
	c.style.height = `${el.getBoundingClientRect().height}px`
	c.style.width = `${el.getBoundingClientRect().width}px`
	return c
}
