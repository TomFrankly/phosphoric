/**
 * `openLightbox` for callers that open it now and then (a double-click, a menu's Open large): the
 * lightbox's code (lightbox.ts and its CSS) is fetched the first time, so a page that only might
 * open it doesn't carry it. `preloadLightbox()` fetches it ahead, on a hover say.
 */
import type { LightboxImageData } from './lightbox'

let loading: Promise<typeof import('./lightbox')> | undefined

/** Fetches the lightbox's code once; a failed fetch is tried again the next time. */
export const lightboxCode = (): Promise<typeof import('./lightbox')> =>
	(loading ??= import('./lightbox').catch((err) => {
		loading = undefined
		throw err
	}))

export const preloadLightbox = (): void => void lightboxCode().catch(() => {})

/** Opens `image` (an <img>, zoomed from where it sits, or its data) in the shared lightbox, once its code is in. */
export function openLightbox(image: HTMLImageElement | LightboxImageData): void {
	lightboxCode().then(
		(m) => m.openLightbox(image),
		(err) => console.error("The lightbox didn't load", err),
	)
}
