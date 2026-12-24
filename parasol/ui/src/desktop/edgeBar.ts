/**
 * A bar someone can hide (Show/Hide Toolbar and Show/Hide Status Bar): hidden, it slides
 * out past its window edge and gives up its room; while the pointer is within `reveal` px of that
 * edge (or over the bar) it comes back, and goes again when the pointer leaves.
 *
 *   <footer {@attach edgeBar({ hidden: !writingSetting.view.statusBar, edge: 'bottom' })}>…</footer>
 *
 * The slide runs on the Web Animations API (a CSS transition is lost when the bar's styles flush
 * in the same frame as the change), timed by the motion tokens; under reduced
 * motion it just shows or hides. A hidden bar is `inert` (Tab skips it) and carries
 * `data-edge-hidden`. A page's own top bar (PageShell) hides with its `barHidden` prop instead.
 *
 * `showHideLabel('Toolbar', shown)` is the menu wording for the command that flips one: "Hide
 * Toolbar" while it shows, "Show Toolbar" while it's hidden, as macOS's View menu says it.
 */
import type { Attachment } from 'svelte/attachments'
import { motion } from '@parasolui/tokens/native'
import { motionReduced } from '../motion/reduced'

export type EdgeBarOptions = {
	/** The bar is hidden (it still comes back at the edge). */
	hidden: boolean
	/** The window edge it sits on and slides out past. */
	edge?: 'top' | 'bottom'
	/** How near the edge, in px, the pointer brings it back. */
	reveal?: number
}

/** How near the window edge the pointer brings a hidden bar back. */
export const EDGE_REVEAL = 24

/** Each bar's state, kept across the attachment's reruns (it reruns when `hidden` changes). */
const bars = new WeakMap<HTMLElement, { drawn: boolean; near: boolean; anim: Animation | null }>()

const css = (ease: readonly number[]) => `cubic-bezier(${ease.join(', ')})`

export function edgeBar(options: EdgeBarOptions): Attachment<HTMLElement> {
	const { hidden, edge = 'bottom', reveal = EDGE_REVEAL } = options
	return (el) => {
		let state = bars.get(el)
		const first = !state
		if (!state) {
			state = { drawn: true, near: false, anim: null }
			bars.set(el, state)
		}
		const s = state
		const win = el.ownerDocument.defaultView

		function draw(show: boolean, animate: boolean) {
			if (s.drawn === show) return
			s.drawn = show
			s.anim?.cancel()
			s.anim = null
			// Hidden, a margin as tall as the bar takes its room back and a slide takes it past the edge.
			const margin = edge === 'bottom' ? 'marginBottom' : 'marginTop'
			const height = el.offsetHeight
			const away = `translateY(${edge === 'bottom' ? '' : '-'}100%)`
			const settle = () => {
				el.style[margin] = show ? '' : `${-height}px`
				el.style.transform = show ? '' : away
				el.toggleAttribute('inert', !show)
				el.toggleAttribute('data-edge-hidden', !show)
			}
			// The end state holds underneath the animation, so a cancel or the finish lands there.
			settle()
			if (!animate || motionReduced() || typeof el.animate !== 'function') return
			const open = { [margin]: '0px', transform: 'none' }
			const shut = { [margin]: `${-height}px`, transform: away }
			const anim = el.animate(show ? [shut, open] : [open, shut], {
				duration: show ? motion.duration.slow : motion.duration.base,
				easing: css(show ? motion.easing.enter : motion.easing.exit),
			})
			s.anim = anim
			anim.onfinish = () => {
				if (s.anim === anim) s.anim = null
			}
		}

		const want = () => !hidden || s.near
		draw(want(), !first)
		if (!hidden) {
			s.near = false
			return
		}

		function onmove(e: PointerEvent) {
			const h = win?.innerHeight ?? 0
			const atEdge = edge === 'bottom' ? h - e.clientY <= reveal : e.clientY <= reveal
			const over = e.target instanceof Node && el.contains(e.target)
			const near = atEdge || over
			if (near === s.near) return
			s.near = near
			draw(want(), true)
		}
		function onleave(e: PointerEvent) {
			// The pointer left the window (no element under it).
			if (e.relatedTarget || !s.near) return
			s.near = false
			draw(want(), true)
		}
		win?.addEventListener('pointermove', onmove, { passive: true })
		el.ownerDocument.addEventListener('pointerout', onleave)
		return () => {
			win?.removeEventListener('pointermove', onmove)
			el.ownerDocument.removeEventListener('pointerout', onleave)
		}
	}
}

/** The menu wording for a bar's command: "Hide Toolbar" while it shows, "Show Toolbar" while hidden. */
export const showHideLabel = (name: string, shown: boolean) => `${shown ? 'Hide' : 'Show'} ${name}`
