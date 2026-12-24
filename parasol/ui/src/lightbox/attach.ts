/**
 * `{@attach lightbox()}` on a picture that is the thing itself (an image property's value, a
 * page's header image): a double-click opens it in the lightbox, zoomed from where it sits (design
 * rule 96). It shows a zoom-in pointer and the tooltip "Double-click to open it large". When the
 * element takes focus (a tabindex), ↵ or Space opens it too.
 *
 * A thumbnail opens its full picture, and a clip's still plays the clip, when the img names them
 * (`data-lightbox-src`, `data-lightbox-video`: lightbox.ts `openLightbox`); the tooltip then says Play.
 *
 * On a wrapper (Media's frame) it opens the image inside. Never on a picture that only stands for
 * its row (a gallery or board card, a list row's thumbnail): there a double-click opens the page.
 *
 *   <img src={pic} alt="" {@attach lightbox()} />
 *   <Media src={cover} alt="" lightbox />
 */
import type { Attachment } from 'svelte/attachments'
import { shellTooltip } from '../desktop/shellTooltip.svelte'
import './trigger.css'
import { openLightbox, preloadLightbox } from './open'

export const LIGHTBOX_TIP = 'Double-click to open it large'
export const LIGHTBOX_PLAY_TIP = 'Double-click to play'

export type LightboxOptions = {
	/** The tooltip; `false` for none (the picture already has one). */
	tip?: string | false
}

const imageIn = (el: Element): HTMLImageElement | null => (el instanceof HTMLImageElement ? el : el.querySelector('img'))

export function lightbox(o: LightboxOptions = {}): Attachment<HTMLElement> {
	return (el) => {
		const open = () => {
			const img = imageIn(el)
			if (!img?.currentSrc && !img?.src) return false
			openLightbox(img)
			return true
		}
		const onDouble = (e: MouseEvent) => {
			if (e.button !== 0) return
			// The picture's own gesture: nothing around it (a row, a page) hears it too.
			if (open()) (e.preventDefault(), e.stopPropagation())
		}
		const onKey = (e: KeyboardEvent) => {
			if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ') || e.metaKey || e.ctrlKey || e.altKey) return
			if (open()) e.preventDefault()
		}
		// Fetched ahead as the pointer or focus comes to it, so a double-click or ↵ opens it at once.
		el.addEventListener('pointerenter', preloadLightbox, { once: true })
		el.addEventListener('focusin', preloadLightbox, { once: true })
		el.classList.add('parasol-lightbox-trigger')
		el.addEventListener('dblclick', onDouble)
		el.addEventListener('keydown', onKey)
		const clip = !!imageIn(el)?.dataset.lightboxVideo
		const untip = o.tip === false ? undefined : shellTooltip({ text: o.tip ?? (clip ? LIGHTBOX_PLAY_TIP : LIGHTBOX_TIP) })(el)
		return () => {
			el.classList.remove('parasol-lightbox-trigger')
			el.removeEventListener('dblclick', onDouble)
			el.removeEventListener('keydown', onKey)
			el.removeEventListener('pointerenter', preloadLightbox)
			el.removeEventListener('focusin', preloadLightbox)
			if (typeof untip === 'function') untip()
		}
	}
}
