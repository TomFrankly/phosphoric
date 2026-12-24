/**
 * A picture as the kit keeps it: where it is, how it's framed, and where it came from. A bare URL
 * is a picture too (`pictureOf`), so a field that held strings keeps working.
 *
 * Framing is a focal point and a zoom, not a crop box: the focal point is the spot that matters
 * (0..1 across and down the picture), and every crop of it, at any size or shape, keeps that spot
 * in view (`frameStyle`). So a cover framed in a side pane still reads right full width, on a
 * phone and on a card's thumbnail.
 */
import { formatBytes as uploadSize } from '@parasolui/uploads/kinds'

/** Who made a picture, and under what terms. */
export type Credit = { text: string; url?: string; license?: string; licenseUrl?: string }

export type Picture = {
	/** The address of the picture to show. */
	src: string
	/** A smaller copy for thumbnails. */
	thumb?: string
	/**
	 * The same picture at other widths, smallest first (the thumbnail among them), for a small place to
	 * pick from by its size and the screen's pixel density: a card's cover takes a sharper copy on a
	 * 2× or 3× screen and the thumbnail on a 1× one. Each `width` is that file's own, in pixels.
	 */
	srcset?: { src: string; width: number }[]
	/** Its main color (a CSS color), drawn in its place until it has loaded. */
	color?: string
	title?: string
	/** The spot that matters, 0..1 across and down. Default: the middle. */
	focus?: [number, number]
	/** 1 fills the frame; more zooms in on the focal point. */
	zoom?: number
	credit?: Credit
	/** A page about the picture at its source (a Commons file page). */
	page?: string
	/** The source it came from, by name ("Wikimedia Commons"). */
	source?: string
	width?: number
	height?: number
	/** A MIME type, `image/jpeg`. */
	type?: string
	/** In bytes. */
	size?: number
	/** A clip's still, shown large before it plays (a picture's own path or URL). Its `thumb` is the small one. */
	poster?: string
	/** A clip's length, in seconds. */
	duration?: number
}

/** Whether a value is a clip (a video file): by its type, or by its file's extension. */
export function isClip(p: Pick<Picture, 'src' | 'type'> | null | undefined): boolean {
	if (!p) return false
	if (p.type) return p.type.startsWith('video/')
	return /\.(mp4|m4v|webm|mov)([?#]|$)/i.test(p.src)
}

/**
 * What a small place (a table cell, a card's cover) shows for a value: its thumbnail, else itself;
 * a clip's thumbnail or poster, never the clip (null when it has neither), so no player is made.
 */
export function stillOf(p: Picture | null | undefined): string | null {
	if (!p) return null
	return isClip(p) ? (p.thumb ?? p.poster ?? null) : (p.thumb ?? p.src)
}

/** An address as one candidate in an `srcset` attribute, where a space or comma would split it. */
const candidate = (src: string) => src.replace(/ /g, '%20').replace(/,/g, '%2C')

/** A picture's `srcset` attribute (`a.webp 400w, b.webp 1000w`) from its `srcset` list; undefined without one, or for a clip. */
export function srcsetOf(p: Picture | null | undefined): string | undefined {
	if (!p?.srcset?.length || isClip(p)) return undefined
	const list = p.srcset.filter((s) => s.src && s.width > 0)
	return list.length ? list.map((s) => `${candidate(s.src)} ${Math.round(s.width)}w`).join(', ') : undefined
}

/**
 * The `sizes` attribute for a picture drawn `width` CSS px wide: cropped to fill a box of `ratio`
 * (width ÷ height, a card's 16:10), a picture wider than the box shows its full height, so more of
 * its width, and a zoomed one more again. `contain` shows it at the box's width.
 */
export function coverSizes(p: Pick<Picture, 'width' | 'height' | 'zoom'> | null | undefined, width: number, { ratio = 16 / 10, fit = 'cover' }: { ratio?: number; fit?: 'cover' | 'contain' } = {}): string {
	const own = p?.width && p.height ? p.width / p.height : ratio
	const scale = fit === 'contain' ? 1 : Math.max(1, own / ratio) * Math.max(1, p?.zoom ?? 1)
	return `${Math.ceil(width * scale)}px`
}

/** A clip's length as players show it: `0:05`, `12:40`, `1:02:03`. */
export function clipLength(seconds: number): string {
	const s = Math.max(0, Math.round(seconds))
	const h = Math.floor(s / 3600)
	const m = Math.floor((s % 3600) / 60)
	const ss = String(s % 60).padStart(2, '0')
	return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** A field's value as a picture: a URL string or a Picture; anything else is none. */
export function pictureOf(value: unknown): Picture | null {
	if (typeof value === 'string') return value ? { src: value } : null
	if (value && typeof value === 'object' && typeof (value as Picture).src === 'string' && (value as Picture).src) return value as Picture
	return null
}

/** The address to show for a value (a URL string or a Picture). */
export const srcOf = (value: unknown): string | null => pictureOf(value)?.src ?? null

export const MIN_ZOOM = 1
export const MAX_ZOOM = 5
export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))
const unit = (v: number) => Math.min(1, Math.max(0, v))

/**
 * Inline style for an `<img>` with `object-fit: cover` that frames it on its focal point and zoom.
 * `object-position` puts the focal point at the same place in the frame as in the picture, so it is
 * always in view, and the zoom scales around that point, so it stays put. The frame needs
 * `overflow: hidden`.
 */
export function frameStyle(p: Pick<Picture, 'focus' | 'zoom'> | null | undefined): string {
	const [x, y] = p?.focus ?? [0.5, 0.5]
	const z = clampZoom(p?.zoom ?? 1)
	const at = `${(unit(x) * 100).toFixed(2)}% ${(unit(y) * 100).toFixed(2)}%`
	return `object-fit: cover; object-position: ${at};${z !== 1 ? ` transform: scale(${z.toFixed(3)}); transform-origin: ${at};` : ''}`
}

/** Whether two framings are the same. */
export const sameFrame = (a: Pick<Picture, 'focus' | 'zoom'>, b: Pick<Picture, 'focus' | 'zoom'>) =>
	(a.focus?.[0] ?? 0.5) === (b.focus?.[0] ?? 0.5) && (a.focus?.[1] ?? 0.5) === (b.focus?.[1] ?? 0.5) && (a.zoom ?? 1) === (b.zoom ?? 1)

/** One line of a picture's details: a name and a value you can copy. */
export type InfoRow = { label: string; value: string; href?: string }

/** A size in bytes the way details show it, as Finder does: `15 bytes`, `840 KB`, `2.4 MB` (@parasolui/uploads' formatBytes). */
export const formatBytes = (bytes: number): string => uploadSize(bytes)

/** A MIME type as a file type: `image/png` → `PNG`. */
export function typeLabel(type: string): string {
	const sub = type.split('/')[1]?.split('+')[0] ?? ''
	return sub === 'jpg' || sub === 'jpeg' ? 'JPEG' : sub.toUpperCase()
}

/** The file name at the end of an address, decoded: `Lindesnes_fyr.jpg`. */
export function fileName(src: string): string {
	if (src.startsWith('data:') || src.startsWith('blob:')) return ''
	try {
		return decodeURIComponent(new URL(src).pathname.split('/').pop() ?? '')
	} catch {
		return ''
	}
}

/**
 * A picture's details, in the order people look for them: what it is, who made it, its licence,
 * where it came from, then the file. Rows with nothing to say are left out. `measured` fills in the
 * size of the picture as it loaded when the picture doesn't say.
 */
export function infoRows(p: Picture, measured?: { width: number; height: number }): InfoRow[] {
	const rows: InfoRow[] = []
	const name = p.title || fileName(p.src)
	if (name) rows.push({ label: 'Name', value: name })
	if (p.credit?.text) rows.push({ label: 'Author', value: p.credit.text, href: p.credit.url })
	if (p.credit?.license) rows.push({ label: 'License', value: p.credit.license, href: p.credit.licenseUrl })
	if (p.source) rows.push({ label: 'Source', value: p.source, href: p.page })
	else if (p.page) rows.push({ label: 'Page', value: p.page, href: p.page })
	const w = p.width ?? measured?.width
	const h = p.height ?? measured?.height
	if (w && h) rows.push({ label: 'Dimensions', value: `${w} × ${h}` })
	if (p.type) rows.push({ label: 'Type', value: typeLabel(p.type) })
	if (p.size) rows.push({ label: 'Size', value: formatBytes(p.size) })
	if (!p.src.startsWith('data:') && !p.src.startsWith('blob:')) rows.push({ label: 'Address', value: p.src, href: p.src })
	return rows
}
