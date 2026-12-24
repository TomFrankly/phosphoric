/**
 * Jelly (a theme's --parasol-tact-squish, design/theme-ideas-gallery/aqua-next.html piece 8): when a
 * switch flips or a checkbox is ticked, the part stretches a little and settles back on the
 * theme's spring (--parasol-tact-spring over --parasol-tact-spring-duration). Scale only, so nothing is
 * laid out (design rule 12), and only on a change, never on first paint.
 *
 * Nothing plays unless tactility is on and the theme sets a squish above 0 (every theme but Aqua
 * leaves it at 0), or under reduced motion and Disable animations (the spring's duration is 0),
 * or without Web Animations (jsdom).
 */
import { tokenMs } from './flip'

/** The squish amount, the spring and its duration as `el` sees them; null when nothing should play. */
function jelly(el: HTMLElement): { amount: number; easing: string; duration: number } | null {
	const tact = el.ownerDocument.documentElement.dataset.parasolTact
	if (!tact || tact === 'off' || typeof el.animate !== 'function') return null
	const style = getComputedStyle(el)
	const amount = Math.min(0.3, parseFloat(style.getPropertyValue('--parasol-tact-squish')) || 0)
	const duration = tokenMs(el, '--parasol-tact-spring-duration')
	if (amount <= 0 || duration <= 0) return null
	return { amount, easing: style.getPropertyValue('--parasol-tact-spring').trim() || 'ease-out', duration }
}

/**
 * A switch thumb moving to its other end: it stretches along its travel and narrows, then
 * settles. Call after the state changes.
 */
export function squishThumb(thumb: HTMLElement | null) {
	if (!thumb) return
	const j = jelly(thumb)
	if (!j) return
	const a = j.amount
	thumb.animate(
		[{ scale: '1 1' }, { scale: `${1 + a * 1.6} ${1 - a * 0.5}`, offset: 0.3 }, { scale: '1 1' }],
		{ duration: j.duration, easing: 'ease-out' },
	)
}

/** A checkbox being ticked: it dips and pops back past its size on the spring. */
export function popCheck(box: HTMLElement | null) {
	if (!box) return
	const j = jelly(box)
	if (!j) return
	box.animate([{ scale: `${1 - j.amount}` }, { scale: '1' }], { duration: j.duration, easing: j.easing })
}
