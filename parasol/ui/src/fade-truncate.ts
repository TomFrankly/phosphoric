import type { Attachment } from 'svelte/attachments'

/**
 * Fade truncation (flourish 61): one line of text that doesn't fit fades out at its end instead of
 * ending in "…". An ellipsis on a clamp cuts at a word and leaves the rest of the line empty; the
 * fade uses all the room there is. The fade shows only while the text is cut off, so a title that
 * fits ends crisp. Pair it with `shellTooltip({ text, truncated: true })` for the full text on hover.
 *
 *     <span class="title" {@attach fadeTruncate()}>{title}</span>
 *
 * The element should be a block (or a flex child with `min-width: 0`); this makes it one line
 * (`white-space: nowrap`, `overflow: hidden`).
 */

/** How long the fade is, in px. */
export const FADE_TRUNCATE_PX = 24

/** The element's text is cut off: wider than its box (one line), or taller (a clamp). */
export const isTruncated = (el: Element) => el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5

/** The mask for an element, fading at its end edge (the left in right-to-left text). */
export function fadeMask(el: HTMLElement, px = FADE_TRUNCATE_PX) {
	const rtl = getComputedStyle(el).direction === 'rtl'
	return `linear-gradient(to ${rtl ? 'left' : 'right'}, var(--parasol-mask-opaque, #000) calc(100% - ${px}px), transparent)`
}

export function fadeTruncate(px = FADE_TRUNCATE_PX): Attachment<HTMLElement> {
	return (el) => {
		el.style.whiteSpace = 'nowrap'
		el.style.overflow = 'hidden'
		el.style.textOverflow = 'clip'
		const update = () => {
			const cut = isTruncated(el)
			el.toggleAttribute('data-truncated', cut)
			const mask = cut ? fadeMask(el, px) : ''
			el.style.maskImage = mask
			el.style.setProperty('-webkit-mask-image', mask)
		}
		update()
		// Its box changes (a column narrows), or its text does (a rename).
		const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
		resized?.observe(el)
		const changed = new MutationObserver(update)
		changed.observe(el, { childList: true, characterData: true, subtree: true })
		return () => {
			resized?.disconnect()
			changed.disconnect()
			el.removeAttribute('data-truncated')
			el.style.maskImage = ''
			el.style.removeProperty('-webkit-mask-image')
		}
	}
}
