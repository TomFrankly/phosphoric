/**
 * The model every source shares, built in or a person's own. A source has one or
 * more collections (Scryfall's sets, a museum's artworks and artists); a collection has fields to filter by, ways to sort, and picture styles (a
 * card's full face or its art). A query names a collection, text, the values picked in each field
 * (any of a field's values, all of the fields) and a sort.
 *
 * Everything a source returns is outside data. The core cleans each result (clean.ts) before
 * anything shows it, so the types here describe what comes out of the cleaner.
 */

/** What a source's results carry, so a part of the UI can take the sources that fit it. */
export type Gives = 'pictures' | 'items' | 'video' | 'links'

/** Who to credit for a picture, and under what terms. */
export type Credit = { text: string; url?: string; license?: string; licenseUrl?: string }

/** One picture of an item in a style: a small one for results and the full one. */
export type StylePicture = { thumb: string; image: string }

/** What's known about an item's picture file, when the source says. */
export type FileInfo = { width?: number; height?: number; type?: string; size?: number }

/** One result from a source. */
export type SourceItem = {
	/** The item's id at its source, used to fetch it again. */
	key: string
	title: string
	subtitle?: string
	/** A small picture for the results. */
	thumb?: string
	/** The full picture. */
	image?: string
	/** A picture to use instead when `image` doesn't load. */
	backup?: string
	/** The item's pictures by style id, when its collection has styles. */
	pictures?: Record<string, StylePicture>
	/** The style `thumb` and `image` are in, once one is picked. */
	style?: string
	/** The collection it was found in. */
	collection?: string
	/** A page people can open about the item. */
	page?: string
	credit?: Credit
	/** The picture file's size and type. */
	file?: FileInfo
	/** The item's data as the source returned it, trimmed to what's worth keeping (never shown as HTML). */
	raw?: unknown
}

export type FieldValue = { value: string; label: string }
/** Something to filter by. Picking several values finds items with any of them. */
export type Field = {
	id: string
	label: string
	values: FieldValue[]
	/** For a field with too many values to list: finds values by text, and its first few for none. */
	search?(text: string, signal?: AbortSignal): Promise<FieldValue[]>
}
export type SortOption = { id: string; label: string }

/**
 * Something about an item that can show under its title: a key of the item's `raw` data, such as a
 * book's authors or a card's type.
 */
export type ItemProperty = {
	/** The key in `raw`. */
	id: string
	label: string
	/** Its value as text, when the usual way doesn't read well. */
	format?(value: unknown): string | undefined
	/** The collection clicking this line opens, such as an icon's set. */
	opens?(item: SourceItem): string | undefined
}

/** A property's value on an item as one line of text, or nothing when the item has none. */
export function propertyText(item: SourceItem, p: ItemProperty): string | undefined {
	const v = (item.raw as Record<string, unknown> | undefined)?.[p.id]
	if (p.format) return p.format(v) || undefined
	if (v == null || v === '') return undefined
	if (Array.isArray(v)) return v.filter((x) => x != null && typeof x !== 'object').join(', ') || undefined
	if (typeof v === 'number') return `${p.label} ${v}`
	if (typeof v === 'boolean') return v ? p.label : undefined
	return typeof v === 'object' ? undefined : String(v)
}

export type PictureStyle = { id: string; label: string; /** Width over height, when it differs from the collection's. */ aspect?: number }

export type Collection = {
	id: string
	name: string
	count?: number
	sub?: string
	noun?: string
	hint?: string
	empty?: string
	aspect?: number
	fields?: Field[]
	/** The first is the default. */
	sorts?: SortOption[]
	/** The first is the default, unless `style` names another. */
	styles?: PictureStyle[]
	style?: string
	/** Whether an empty query lists items; otherwise the source waits for text. */
	browse?: boolean
	properties?: ItemProperty[]
	shown?: string[]
}

export type Query = { text: string; collection?: string; filters: Record<string, string[]>; sort?: string }

export type SearchPage = { items: SourceItem[]; more: boolean; total?: number }

/** A pasted list looked up at a source: each item found with how many of it, and the lines it couldn't find. */
export type ListResult = { found: { item: SourceItem; count: number }[]; missing: string[] }

/** A link in a source's key setup, such as the page that makes keys. */
export type KeyLink = { url: string; label: string }

/** An API key a source needs: how it's sent, where to get one, and a cheap request that checks it. */
export type ApiKey = {
	send: { query: string } | { header: string; prefix?: string }
	keys: KeyLink
	steps: { text: string; link?: KeyLink }[]
	format?: { pattern: RegExp; hint: string }
	check: string | { url: string; body: unknown }
}

/** A source as the app uses it. Sources are written as plugins (plugin.ts); `defineSource` turns one into this. */
export type Source = {
	id: string
	/** "Wikimedia Commons" */
	name: string
	/** A short name for tight places: "Commons". Default: the name. */
	short?: string
	/** An icon name ("lucide:globe"). */
	icon: string
	/** One line for the source list. */
	desc?: string
	/** Its heading in the source list ("Images", "Film & TV"). */
	group?: string
	/** What its results carry. */
	gives: Gives[]
	/** The hosts it talks to; the core refuses any other. */
	hosts: string[]
	/** What one item is called: "picture", "book". */
	noun?: string
	/** The search field's placeholder, when "Type to search" won't do. */
	hint?: string
	/** The shape of its pictures, width over height. */
	aspect?: number
	collectionLabel?: string
	samples?: string[]
	/** Whether an empty query lists items, for a source without collections. */
	browse?: boolean
	/** Whether its search is local and quick (runs as you type) rather than remote (after a pause). */
	local?: boolean
	properties?: ItemProperty[]
	shown?: string[]
	/**
	 * Where its results' credits must show: 'cards' puts each credit under its card wherever the
	 * results are shown, as some sources' terms ask (the photographer and the source, linked). Default:
	 * credits are in each result's menu and, once it's chosen, its Info.
	 */
	credits?: 'cards'
	/** The source's own site, linked as "on <name>" in a card's credit (with any referral parameters its terms ask for). */
	home?: string
	/** The API key it needs, when it needs one, with a way to try one. */
	key?: ApiKey & { test(key: string, signal?: AbortSignal): Promise<void> }
	collections?(signal?: AbortSignal): Promise<Collection[]>
	/** Page 0 and on. Every item has been through the cleaner. */
	search(query: Query, page: number, signal?: AbortSignal): Promise<SearchPage>
	/** The item with this key now, for Refresh. */
	get?(key: string, signal?: AbortSignal): Promise<SourceItem | null>
	/**
	 * The item ready to use, once a person picks it: a source whose results are previews makes the
	 * full thing here (Gradients paints full size), and one whose terms ask to be told a result was
	 * used hears it here (a source that counts downloads).
	 */
	use?(item: SourceItem, signal?: AbortSignal): Promise<SourceItem>
	list?: { hint: string; about?: string; find(text: string, signal?: AbortSignal): Promise<ListResult> }
}

/** The one collection of a source that has none of its own. */
export const ALL: Collection = { id: 'all', name: 'All' }

/** A text-only query. */
export const textQuery = (text: string): Query => ({ text, filters: {} })

/** The item showing its picture in `style`, when it has one in that style. */
export function withStyle(item: SourceItem, style: string | undefined): SourceItem {
	const p = style ? item.pictures?.[style] : undefined
	return p ? { ...item, ...p, style } : item
}

/** Results per page, for sources that let us choose. */
export const PAGE = 24

/** "art-type" → "Art Type". */
export const titleCase = (name: string) =>
	name
		.split('-')
		.map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
		.join(' ')
