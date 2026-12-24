/**
 * What you can do with a picture, the same everywhere it shows (a picker card's ⋯ menu, a cover's
 * bar, the lightbox's toolbar): copy it, download it, open it in a new tab, copy its address,
 * open its page at the source. Each returns whether it worked, so the caller can say so.
 */
import { downloadName, rasterToPng, readPicture } from './files'
import { webHref } from '../components/value/fit'
import type { Picture } from './picture'

/**
 * A shell around the page (an iOS or Android app) that copies and shares a picture itself: in a web
 * view a download goes nowhere, and copying asks for a tap in the page that a native menu isn't.
 */
export type PictureHost = {
	/** Puts a PNG on the clipboard. */
	copy(png: Blob): Promise<boolean>
	/** Opens the system's share sheet (Save Image, Messages, …). */
	share(picture: Blob, name: string): Promise<boolean>
	/** Shows a picture on the whole screen, from where `img` sits. Without it the page's own lightbox does. */
	view?(img: HTMLImageElement, share: () => void): void
}
let host: PictureHost | null = null
/** Hands Copy image, Download and a tapped picture's viewer to a shell (null gives them back). */
export const setPictureHost = (next: PictureHost | null): void => void (host = next)
export const pictureHost = (): PictureHost | null => host

const webAddress = (src: string) => webHref(src) !== null

/**
 * Copies the picture itself (as PNG, which every app pastes). False when the browser can't, the
 * server won't let it be read, or its bytes aren't a picture (`readPicture`).
 */
export async function copyPicture(p: Picture): Promise<boolean> {
	if (host) {
		try {
			const { blob, picture } = await readPicture(p.src)
			return picture && (await host.copy(blob.type === 'image/png' ? blob : await rasterToPng(blob)))
		} catch {
			return false
		}
	}
	if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
	try {
		// The clipboard takes a promise, so Safari keeps the click's permission while it loads.
		const png = readPicture(p.src).then(({ blob, picture }) => {
			if (!picture) throw new Error('Not a picture.')
			return blob.type === 'image/png' ? blob : rasterToPng(blob)
		})
		await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
		return true
	} catch {
		return false
	}
}

/**
 * Saves the picture as a file, named for it. Its bytes are read and typed by what they are
 * (`readPicture`), so a file that isn't a picture is saved, never opened. When it can't be read
 * (another site that doesn't allow it), a web address on another site opens in a new tab; the
 * app's own addresses and blob and data addresses never open.
 */
export async function downloadPicture(p: Picture): Promise<boolean> {
	try {
		const { blob } = await readPicture(p.src)
		if (host) return await host.share(blob, downloadName(p.src, p.title ?? '', blob.type))
		const url = URL.createObjectURL(blob)
		const a = document.createElement('a')
		a.href = url
		a.download = downloadName(p.src, p.title ?? '', blob.type)
		a.click()
		setTimeout(() => URL.revokeObjectURL(url), 0)
		return true
	} catch {
		return otherSite(p.src) ? openPicture(p) : false
	}
}

/** A web address on another site than the page's. */
function otherSite(src: string): boolean {
	const href = webHref(src)
	if (!href || typeof location === 'undefined') return false
	return new URL(href).origin !== location.origin
}

/** Opens the picture alone in a new tab. Only web addresses (rule 75). */
export function openPicture(p: Picture): boolean {
	const href = webHref(p.src)
	if (!href) return false
	window.open(href, '_blank', 'noopener,noreferrer')
	return true
}

/** Copies the picture's web address. */
export async function copyPictureAddress(p: Picture): Promise<boolean> {
	if (!webAddress(p.src)) return false
	try {
		await navigator.clipboard.writeText(p.src)
		return true
	} catch {
		return false
	}
}

/** Opens the picture's page at its source (its Commons file page). */
export function openPicturePage(p: Picture): boolean {
	const href = webHref(p.page)
	if (!href) return false
	window.open(href, '_blank', 'noopener,noreferrer')
	return true
}

/** "Open on Wikimedia Commons", or "Open at the source" when the source has no name. */
export const pageLabel = (p: Picture) => (p.source ? `Open on ${p.source}` : 'Open at the source')
