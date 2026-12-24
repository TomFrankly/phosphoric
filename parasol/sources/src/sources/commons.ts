/**
 * Wikimedia Commons: 100 million free pictures, each with its own licence. With no search it shows
 * the newest featured pictures. No key; called with `origin=*`, which lets a browser call it
 * straight from the page.
 */
import { defineSource, plainText, textQuery, type SourceContext, type SourceItem } from '../core'

const API =
	'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1920&iiextmetadatafilter=ObjectName|Artist|LicenseShortName|LicenseUrl'

/** A Commons thumbnail address at another width (Commons caches standard widths: 500, 1280, 1920). */
export const thumbAt = (url: string, width: number) => (url.includes('/thumb/') ? url.replace(/\/\d+px-([^/]*)$/, `/${width}px-$1`) : url)

type CommonsPage = {
	title: string
	index?: number
	imageinfo?: {
		url: string
		thumburl?: string
		descriptionurl?: string
		width: number
		height: number
		size?: number
		mime: string
		extmetadata?: Record<string, { value?: string }>
	}[]
}
export type CommonsReply = { query?: { pages?: CommonsPage[] }; continue?: unknown }

/** Items from a Commons API reply, in its search order. Only photos and drawings a browser shows (no SVG, PDF or video). Not yet cleaned. */
export function commonsItems(reply: CommonsReply): SourceItem[] {
	const pages = [...(reply.query?.pages ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
	return pages.flatMap((p): SourceItem[] => {
		const ii = p.imageinfo?.[0]
		if (!ii || !/^image\/(jpeg|png|webp|gif)$/.test(ii.mime)) return []
		const m = ii.extmetadata ?? {}
		const file = p.title.replace(/^File:/, '')
		const artist = plainText(m.Artist?.value)
		const license = plainText(m.LicenseShortName?.value)
		const image = ii.thumburl ?? ii.url
		return [
			{
				key: p.title,
				image,
				thumb: thumbAt(image, 500),
				title: plainText(m.ObjectName?.value) || file.replace(/\.\w+$/, '').replace(/_/g, ' '),
				credit: artist || license ? { text: artist || 'Unknown', url: ii.descriptionurl, license: license || undefined, licenseUrl: m.LicenseUrl?.value || undefined } : undefined,
				page: ii.descriptionurl,
				file: { width: ii.width, height: ii.height, type: ii.mime, size: ii.size },
			},
		]
	})
}

const COMMONS_PAGE = 40

/** The Commons API address for page `page` of a search; with no query, the newest featured pictures (one page). */
export function commonsUrl(query: string, page = 0): string {
	const q = query.trim()
	return q
		? `${API}&generator=search&gsrnamespace=6&gsrlimit=${COMMONS_PAGE}${page ? `&gsroffset=${page * COMMONS_PAGE}` : ''}&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}`
		: `${API}&generator=categorymembers&gcmtitle=Category:Featured_pictures_on_Wikimedia_Commons&gcmtype=file&gcmsort=timestamp&gcmdir=desc&gcmlimit=40`
}

/** The file title in a Commons file page address (`File:Lindesnes_fyr.jpg`), or null. */
export function commonsFileTitle(url: string): string | null {
	const m = /^https:\/\/commons\.(?:m\.)?wikimedia\.org\/wiki\/(File:[^?#]+)/i.exec(url.trim())
	try {
		return m ? decodeURIComponent(m[1]).replace(/ /g, '_') : null
	} catch {
		// A `%` that isn't an escape: not an address Commons gives.
		return null
	}
}

async function fileItem(title: string, ctx: SourceContext): Promise<SourceItem | null> {
	const [found] = commonsItems(await ctx.json<CommonsReply>(`${API}&titles=${encodeURIComponent(title)}`))
	return found ?? null
}

export const commons = defineSource({
	id: 'commons',
	name: 'Wikimedia Commons',
	short: 'Commons',
	icon: 'lucide:globe',
	group: 'Images',
	desc: 'Free pictures, each with its own license. With no search it shows the newest featured pictures.',
	gives: ['pictures'],
	hosts: ['commons.wikimedia.org'],
	noun: 'picture',
	aspect: 1,
	browse: true,
	search: async (query, page, ctx) => {
		const reply = await ctx.json<CommonsReply>(commonsUrl(query.text, page))
		// A search pages by offset; the featured list would need Commons' continue token, so it's one page.
		return { items: commonsItems(reply), more: !!query.text.trim() && !!reply.continue }
	},
	get: (key, ctx) => fileItem(key, ctx),
	explain: (status) => (status === 429 ? new Error('Commons is busy. Try again in a moment.') : undefined),
})

/** The item a Commons file page shows, or null when the address isn't one or the file isn't a picture a browser shows. */
export async function commonsFromLink(url: string, signal?: AbortSignal): Promise<SourceItem | null> {
	const title = commonsFileTitle(url)
	return title && commons.get ? commons.get(title, signal) : null
}

