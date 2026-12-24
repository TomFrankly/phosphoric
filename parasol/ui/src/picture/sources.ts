/**
 * Pictures from sources. Sources live in @parasolui/sources, the same plugins every part of an app
 * searches (pictures, films, books); this file only turns their items into the kit's Picture.
 * The app sets its sources once at its root and the picker takes the ones that give pictures:
 *
 *   import { setSources } from '@parasolui/sources'
 *   import { commons } from '@parasolui/sources/commons'
 *   import { gradients } from '@parasolui/ui/picture'
 *   setSources([gradients, commons])
 *   <PicturePicker chosen={cover?.src} onpick={(p) => (cover = p)} />
 *
 * Everything a source returns has been cleaned by the sources core before it gets here.
 */
import { pictureHref, sourcesThatGive, textQuery, type Source, type SourceItem } from '@parasolui/sources'
import { commons, commonsFromLink } from '@parasolui/sources/commons'
import { gradients } from './gradients'
import type { Picture } from './picture'
import type { BrowseSource } from '../source-browser/model'

export type { Source }

/** A source's item as a picture, or null when it carries none. */
export function toPicture(item: SourceItem, source?: Pick<Source, 'name'>): Picture | null {
	const src = item.image ?? item.thumb
	if (!src) return null
	const p: Picture = {
		src,
		thumb: item.thumb,
		title: item.title,
		credit: item.credit,
		page: item.page,
		source: source?.name,
		width: item.file?.width,
		height: item.file?.height,
		type: item.file?.type,
		size: item.file?.size,
	}
	for (const k of Object.keys(p) as (keyof Picture)[]) if (p[k] === undefined) delete p[k]
	return p
}

/** A picture as a source item, for an app's own list of pictures (`listSource({ items })`). */
export function pictureItem(p: Picture): SourceItem {
	return {
		key: p.title || p.src,
		title: p.title || 'Image',
		image: p.src,
		thumb: p.thumb,
		credit: p.credit,
		page: p.page,
		file: { width: p.width, height: p.height, type: p.type, size: p.size },
	}
}

/** The app's sources that give pictures; Gradients and Wikimedia Commons when it has set none. */
export function pictureSources(): Source[] {
	const set = sourcesThatGive('pictures')
	return set.length ? set : [gradients, commons]
}

/** Where each searched picture came from, so using one can be reported to its source. */
const origins = new WeakMap<Picture, { source: Source; item: SourceItem }>()

/** One page of a source's results as pictures (page 0 and on); an empty query is the source's own pick (featured, newest). */
async function picturesOf(source: Source, query: string, page: number, signal?: AbortSignal): Promise<{ pictures: Picture[]; more: boolean; total?: number }> {
	const found = await source.search(textQuery(query), page, signal)
	const pictures = found.items.flatMap((item): Picture[] => {
		const p = toPicture(item, source)
		if (p) origins.set(p, { source, item })
		return p ? [p] : []
	})
	return { pictures, more: found.more, total: found.total }
}

/** Searches one source for pictures: its first page. */
export async function searchPictures(source: Source, query: string, signal?: AbortSignal): Promise<Picture[]> {
	return (await picturesOf(source, query, 0, signal)).pictures
}

/** A source for SourceBrowser, with the @parasolui/sources source it pages through. */
export type PictureBrowseSource = BrowseSource<Picture> & { from: Source }
const browsable = new WeakMap<Source, PictureBrowseSource>()

/**
 * A source of pictures as SourceBrowser takes it: its pages one at a time, a picture already shown
 * for this search left out of later pages (two cards with one address would share a key). The same
 * object for the same source, so the browser keeps its place.
 */
export function browsePictures(source: Source): PictureBrowseSource {
	let made = browsable.get(source)
	if (made) return made
	let seen = new Set<string>()
	made = {
		from: source,
		id: source.id,
		name: source.name,
		short: source.short,
		icon: source.icon,
		hint: source.hint,
		local: source.local,
		link: (p) => p.page,
		credit: (p) => (p.credit ? { author: p.credit.text, authorUrl: p.credit.url, license: p.credit.license, licenseUrl: p.credit.licenseUrl } : undefined),
		async search(query, page, signal) {
			const found = await picturesOf(source, query.trim(), page, signal)
			if (page === 0) seen = new Set()
			const items = found.pictures.filter((p) => !seen.has(p.src) && !!seen.add(p.src))
			return { groups: [{ id: 'results', items }], more: found.more, total: found.total }
		},
	}
	browsable.set(source, made)
	return made
}

/**
 * A searched picture ready to use, once a person picks it: full size where the results were
 * previews (Gradients), and its source told where its terms ask. It's the picture as it
 * was when the source has nothing to add or can't be reached.
 */
export async function usePicture(picture: Picture, signal?: AbortSignal): Promise<Picture> {
	const from = origins.get(picture)
	if (!from?.source.use) return picture
	try {
		return toPicture(await from.source.use(from.item, signal), from.source) ?? picture
	} catch {
		return picture
	}
}

/**
 * A picture from a pasted address: a Commons file page becomes its picture with its credit; any
 * other https address is used as it is. Throws, with a reason to show, for anything else.
 */
export async function pictureFromLink(url: string, { signal }: { signal?: AbortSignal } = {}): Promise<Picture> {
	const text = url.trim()
	if (/^https:\/\/commons\.(?:m\.)?wikimedia\.org\/wiki\/File:/i.test(text)) {
		const item = await commonsFromLink(text, signal)
		const found = item && toPicture(item, commons)
		if (!found) throw new Error('That Commons page has no image a browser can show.')
		return found
	}
	const src = /^https:\/\//i.test(text) ? pictureHref(text) : undefined
	if (!src) throw new Error('Paste an image URL that starts with https://')
	return { src }
}
