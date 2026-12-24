/**
 * One left edge and one right edge for the bars stacked at the top of a page (a Notice bar, the
 * PageHeader, a page's tabs, a data view's toolbar): the first glyph of each bar sits on the bar
 * gutter, and the last control of each ends on it. A ghost button's box is wider than its icon,
 * and a tab's fill wider than its label, so a bar that only pads by the gutter starts its first
 * icon a few pixels in, by however much padding its first control has. `barEdges` measures that
 * and takes it off the bar's padding: the fills hang out past the gutter, the glyphs line up.
 *
 * The gutter is `--parasol-bar-gutter`, set where bars should line up (DesktopShell's main area
 * sets it to `--parasol-gutter`, the page's edge room). Where it isn't set (a view inside a page's
 * column), the bar keeps its own padding and nothing hangs. The bar's CSS reads the two lengths
 * this sets:
 *
 *   .bar {
 *     padding-inline:
 *       calc(var(--parasol-bar-gutter, 12px) - var(--parasol-bar-hang-start, 0px))
 *       calc(var(--parasol-bar-gutter, 12px) - var(--parasol-bar-hang-end, 0px));
 *   }
 *   <div class="bar" {@attach barEdges()}>…</div>
 *
 * What counts as a glyph: text, an icon (an svg or img), a loading placeholder, and the whole box
 * of a control that draws one at rest (a filled or outline button, a text field), whose edge is
 * what the eye reads (a Select's trigger, a number field: BOXED below). A ghost button's hover fill doesn't count, so nothing moves on hover. It
 * measures again when the bar's size or content changes, before the browser paints.
 */
import type { Attachment } from 'svelte/attachments'

/**
 * A control whose own box shows at rest: its box is its edge, not the glyph inside it. That's a
 * filled or outline button, a text field, a Select's and a Combobox's trigger, and a NumberField or
 * TimeField (their border is on a label around the input). A SegmentedControl has no track, and its
 * chosen option's fill is a tab's: it hangs like a ghost button's hover. A Select drawn by its caller
 * (`look="parasol"`) is the caller's button, which this list already reads. A ghost button its caller
 * fills at rest (a filter bar's chip, a pill) says so with `data-boxed`.
 */
const BOXED = [
	'[data-boxed]',
	"[data-slot='button']:not([data-variant='ghost'], [data-variant='link'])",
	"input:not([type='checkbox'], [type='radio'], [type='hidden'])",
	'textarea',
	'select',
	"[data-slot='select-trigger'][data-size]",
	"[data-slot='combobox-trigger']",
	'.parasol-number-field',
	".parasol-time-field:not([data-look='quiet'])",
].join(', ')

/** The start and end (left and right on screen) of what a bar draws, clipped as it shows, or null when it draws nothing. */
export function barInk(bar: HTMLElement): { left: number; right: number } | null {
	let left = Infinity
	let right = -Infinity
	const add = (r: DOMRect | { left: number; right: number; width: number; height: number }, clips: DOMRect[]) => {
		// A visually hidden label (sr-only) is a 1px box: not something on screen.
		if (r.width <= 1 && r.height <= 1) return
		let l = r.left
		let rr = r.right
		for (const c of clips) {
			l = Math.max(l, c.left)
			rr = Math.min(rr, c.right)
		}
		if (rr - l <= 0) return
		left = Math.min(left, l)
		right = Math.max(right, rr)
	}
	const walk = (el: Element, clips: DOMRect[]) => {
		for (const node of el.childNodes) {
			if (node.nodeType === Node.TEXT_NODE) {
				if (!node.textContent?.trim()) continue
				const range = document.createRange()
				range.selectNodeContents(node)
				for (const r of range.getClientRects()) add(r, clips)
				continue
			}
			if (!(node instanceof Element)) continue
			const s = getComputedStyle(node)
			if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse' || s.opacity === '0') continue
			if (s.position === 'fixed') continue
			if (node.matches(BOXED) || node.matches('svg, img, [data-slot="skeleton"]')) {
				add(node.getBoundingClientRect(), clips)
				continue
			}
			const clipped = s.display !== 'contents' && /hidden|clip|auto|scroll/.test(`${s.overflowX || s.overflow} ${s.overflowY || s.overflow}`)
			walk(node, clipped ? [...clips, node.getBoundingClientRect()] : clips)
		}
	}
	walk(bar, [])
	return left === Infinity ? null : { left, right }
}

/** Takes the bar's first glyph and its last control's glyph out to the bar gutter (`--parasol-bar-gutter`), wherever that's set. */
export function barEdges(): Attachment<HTMLElement> {
	return (bar) => {
		const set = (name: string, px: number | null) => {
			const next = px === null ? '' : `${Math.round(px * 100) / 100}px`
			if (bar.style.getPropertyValue(name) === next) return
			if (px === null) bar.style.removeProperty(name)
			else bar.style.setProperty(name, next)
		}
		const measure = () => {
			const s = getComputedStyle(bar)
			const ink = s.getPropertyValue('--parasol-bar-gutter').trim() ? barInk(bar) : null
			if (!ink) {
				set('--parasol-bar-hang-start', null)
				set('--parasol-bar-hang-end', null)
				return
			}
			const box = bar.getBoundingClientRect()
			const px = (v: string) => parseFloat(v) || 0
			// How far in from the content box's edges the glyphs start and end: what the padding gives up.
			// (The content box moves with the padding, and the glyphs with it, so this doesn't depend on the hang already set.)
			const inLeft = ink.left - (box.left + px(s.borderLeftWidth) + px(s.paddingLeft))
			const inRight = box.right - px(s.borderRightWidth) - px(s.paddingRight) - ink.right
			const rtl = s.direction === 'rtl'
			// Only a control's own padding hangs: a glyph far in (nothing at that end, centered content) is left alone.
			// One already pulled past the edge (a header's lead, pulled in for a ghost Back button, holding a
			// boxed control) hangs the other way: the bar pads a little more, so its box still sits on the gutter.
			const fits = (n: number) => (Math.abs(n) > 0.25 && n < 16 && n > -16 ? n : null)
			set('--parasol-bar-hang-start', fits(rtl ? inRight : inLeft))
			set('--parasol-bar-hang-end', fits(rtl ? inLeft : inRight))
		}
		// Now, before the browser paints, and again whenever the bar's size or content changes. The
		// size is its border box, which the hang (padding) doesn't change, so setting it never loops.
		measure()
		const resize = new ResizeObserver(measure)
		resize.observe(bar, { box: 'border-box' })
		const changes = new MutationObserver(measure)
		changes.observe(bar, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-step', 'data-labels', 'data-state', 'data-variant', 'data-size'] })
		return () => {
			resize.disconnect()
			changes.disconnect()
		}
	}
}
