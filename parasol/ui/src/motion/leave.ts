/**
 * A menu that unmounts instead of closing (a host's context menu that its overlay layer drops, so
 * Bits UI never sets `data-state="closed"`) still leaves with the kit's menu exit
 * (`menuMotionClass`, menu.variants.ts): back to 96% toward its trigger while it fades, over
 * `EXIT_FACTOR` of the `base` step on the `exit` curve. Transform and opacity only (rule 12).
 *
 * `leaveMenu(surface)` runs just before the menu goes. It copies the menu's positioned box (Bits
 * UI's floating wrapper) into the same parent as an inert, hidden-from-everything ghost and
 * plays the exit on that, then removes it. The ghost:
 * - keeps the menu's look: it is a deep clone with the `[data-parasol-menu]` tokens copied inline,
 *   but it carries none of the menu's markers (`data-parasol-menu`, `data-parasol-context-menu`, roles,
 *   ids, `data-state`), so nothing that asks "is a menu open?" sees it;
 * - takes no pointer, focus or screen-reader input (`inert`, `aria-hidden`, no pointer events).
 * Reduced motion (the OS setting, setMotion's attribute or the caller's `reduced`): the ghost
 * only fades, over `--parasol-duration-fade`, the one step reduced motion keeps, so the
 * menu crossfades out as the kit's menus do (motion.css). A 0ms token or no Web Animations
 * (jsdom): no ghost, the menu just goes.
 */
import { motionReduced } from './reduced'
import { MENU_SCALE_FROM } from '../components/menu/menu.variants'
import { tokenMs } from './flip'
import { EXIT_FACTOR } from './travel'

/** Markers a ghost must not carry: they would make it count as an open menu. */
const MARKERS = ['data-parasol-menu', 'data-parasol-context-menu', 'data-state', 'data-slot', 'id', 'role', 'aria-labelledby', 'aria-activedescendant', 'tabindex']

/** The custom properties the `[data-parasol-menu]` rules declare (kit.css), as `el` sees them. */
function menuTokens(el: HTMLElement): [string, string][] {
	const style = getComputedStyle(el)
	const out: [string, string][] = []
	for (let i = 0; i < style.length; i++) {
		const name = style[i]!
		if (name.startsWith('--parasol-menu')) out.push([name, style.getPropertyValue(name)])
	}
	return out
}

/** How long a menu's exit runs, in ms, as `el` sees the tokens: 70% of the base step, or the
 *  fade step under reduced motion. */
export function menuLeaveMs(el: Element, reduced = false): number {
	if (reduced) return Math.round(tokenMs(el, '--parasol-duration-fade'))
	return Math.round(tokenMs(el, '--parasol-duration-base') * EXIT_FACTOR)
}

/** Plays the menu exit on a ghost of `surface` (the `[data-parasol-menu]` element). Returns the animation, if any. */
export function leaveMenu(surface: HTMLElement | null | undefined, { reduced = false }: { reduced?: boolean } = {}): Animation | null {
	if (!surface?.isConnected || typeof surface.animate !== 'function') return null
	const view = surface.ownerDocument.defaultView
	if (!view) return null
	const fade = reduced || motionReduced(surface.ownerDocument)
	const duration = menuLeaveMs(surface, fade)
	if (duration <= 0) return null
	const box = (surface.closest('[data-bits-floating-content-wrapper]') as HTMLElement | null) ?? surface
	const parent = box.parentElement
	if (!parent) return null

	const tokens = menuTokens(surface)
	const surfaceStyle = getComputedStyle(surface)
	const origin = surfaceStyle.transformOrigin
	const ghost = box.cloneNode(true) as HTMLElement
	const ghostSurface = box === surface ? ghost : (ghost.querySelector('[data-parasol-menu]') as HTMLElement | null)
	for (const el of [ghost, ...ghost.querySelectorAll<HTMLElement>('*')]) {
		for (const name of MARKERS) el.removeAttribute(name)
	}
	if (ghostSurface) {
		for (const [name, value] of tokens) ghostSurface.style.setProperty(name, value)
		// Its own size and paint as they were: the kit classes stay, the tokens are inline now.
		ghostSurface.style.width = `${surface.offsetWidth}px`
		ghostSurface.style.height = `${surface.offsetHeight}px`
		ghostSurface.style.overflow = 'hidden'
		ghostSurface.style.animation = 'none'
		ghostSurface.style.transformOrigin = origin
	}
	ghost.setAttribute('aria-hidden', 'true')
	ghost.setAttribute('data-parasol-menu-ghost', '')
	ghost.inert = true
	ghost.style.pointerEvents = 'none'
	// Last in the parent, not next to the menu: Svelte removes a block's whole run of sibling
	// nodes, so a ghost inside that run would go with the menu.
	parent.append(ghost)
	const target = ghostSurface ?? ghost
	const animation = fade
		? target.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'linear', fill: 'forwards' })
		: target.animate(
				[
					{ opacity: 1, transform: 'scale(1)' },
					{ opacity: 0, transform: `scale(${MENU_SCALE_FROM})` },
				],
				{ duration, easing: surfaceStyle.getPropertyValue('--parasol-ease-exit').trim() || 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
			)
	const drop = () => ghost.remove()
	animation.finished.then(drop, drop)
	return animation
}
