/**
 * Getting a desk picture ready before Paper mode shows it.
 *
 * - `preloadPaper(bg)`: start loading and decoding a picture now, on intent (the ⋯ menu opening,
 *   the palette highlighting Paper mode, a pointer resting on a desk, a page with Paper mode about
 *   to open). Each picture loads once while it's among the last few asked for.
 * - `decodedPaper(src)`: that picture now, if it's decoded (PaperDesk shows it in its first frame).
 * - `paperReady({ timeout })`: a waiter for turning Paper mode on. `await ready(bg)` resolves once
 *   the picture has decoded or after `timeout` (1200ms), whichever is first, and says whether this
 *   is still the latest request: a newer call, or `ready.cancel()`, makes an older one resolve
 *   false, so fast toggles never show a stale desk.
 *
 *     const ready = paperReady()
 *     async function turnOn() { if (await ready(paperBackground(writingSetting.paper.image))) paper = true }
 *     function turnOff() { ready.cancel(); paper = false }
 *
 * PaperDesk then crossfades the picture in (220ms, `--parasol-duration-slow`).
 */
import type { PaperBackground } from './backgrounds.svelte'

/** How long Paper mode waits for its picture before showing the desk's colour instead. */
export const PAPER_READY_TIMEOUT = 1200

/**
 * Pictures asked for, by URL, newest last, shared by every PaperDesk and every preload: a desk made
 * anew (another page opened in its place, Paper mode turned on for another page) finds its picture
 * already decoded and shows it in its first frame. Each is a decoded painting (about 10 MB at
 * 1920 px), so only the last few are kept: the crossfade's pair and one asked for ahead.
 * An older one picked again loads again (from the browser's cache).
 */
const KEEP = 3
const loads = new Map<string, Promise<HTMLImageElement>>()
/** Of those, the ones decoded, ready to show at once. */
const decoded = new Map<string, HTMLImageElement>()

/** Starts loading and decoding a desk picture (or its URL); resolves with the image, or null for none. */
export function preloadPaper(bg: PaperBackground | string | null | undefined): Promise<HTMLImageElement | null> {
	const src = typeof bg === 'string' ? bg : bg?.src
	if (!src || typeof Image === 'undefined') return Promise.resolve(null)
	let p = loads.get(src)
	if (p) {
		// The newest again: it's kept longest.
		loads.delete(src)
		loads.set(src, p)
	} else {
		p = new Promise<HTMLImageElement>((resolve, reject) => {
			const img = new Image()
			img.decoding = 'async'
			// A picture from another site (a museum's) is drawn into WebGL for motion: it must be
			// asked for with CORS, or the canvas is tainted and the texture refused.
			if (/^https?:/.test(src) && typeof location !== 'undefined' && new URL(src, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'
			img.onload = () => {
				const done = () => {
					if (loads.get(src) === mine) decoded.set(src, img)
					resolve(img)
				}
				if (typeof img.decode === 'function') img.decode().catch(() => {}).finally(done)
				else done()
			}
			img.onerror = () => reject(new Error(`Paper background failed to load: ${src}`))
			img.src = src
		})
		const mine = p
		// A failed load can be tried again later.
		p.catch(() => loads.get(src) === mine && loads.delete(src))
		loads.set(src, p)
	}
	while (loads.size > KEEP) {
		const old = loads.keys().next().value!
		loads.delete(old)
		decoded.delete(old)
	}
	return p
}

/** The picture at `src` if it has loaded and decoded (it shows at once), else null. */
export function decodedPaper(src: string | null | undefined): HTMLImageElement | null {
	return (src && decoded.get(src)) || null
}

/** Turning Paper mode on: waits for the picture (up to `timeout`), and only the latest wait wins. */
export type PaperReady = ((bg: PaperBackground | string | null | undefined) => Promise<boolean>) & {
	/** Makes any wait in progress resolve false (Paper mode was turned off meanwhile). */
	cancel(): void
}

export function paperReady({ timeout = PAPER_READY_TIMEOUT }: { timeout?: number } = {}): PaperReady {
	let latest = 0
	const ready = (async (bg: PaperBackground | string | null | undefined): Promise<boolean> => {
		const mine = ++latest
		let timer: ReturnType<typeof setTimeout> | undefined
		const late = new Promise<void>((resolve) => {
			timer = setTimeout(resolve, timeout)
		})
		await Promise.race([preloadPaper(bg).catch((): null => null), late])
		clearTimeout(timer)
		return mine === latest
	}) as PaperReady
	ready.cancel = () => {
		latest++
	}
	return ready
}

/** Forgets every picture asked for (tests). */
export function resetPaperPreloads(): void {
	loads.clear()
	decoded.clear()
}
