/**
 * The low-level part every "pick one from a source" picker shares: IconPicker and PicturePicker.
 * A source is a plugin: an object with a name and icon for the rail, and a `search` that answers
 * one page at a time. The browser (SourceBrowser, @parasolui/ui/source-browser) shows the sources in a
 * rail, searches the chosen one as you type, draws its results in a grid that only draws the rows
 * in view, and asks for the next page as the grid nears its end.
 *
 *   const artworks: BrowseSource<Artwork> = {
 *     id: 'artworks', name: 'Artworks', icon: 'lucide:frame', local: true,
 *     load: once(async (signal) => (all = await getJSON('/artworks.json', signal))),
 *     search: localPages((q) => [{ id: 'all', items: searchNames(all, q) }]),
 *   }
 *
 * A list on the device pages with `localPages`, which ranks once per query (fuzzy, with
 * `searchNames`) and hands out slices; a remote source asks its API for page `n`.
 */

import type { ItemAction, ItemCredit } from './actions'

/** A heading's worth of results ("Smileys & Emotion"); one group without a label for a flat list. */
export type BrowseGroup<T> = { id: string; label?: string; items: T[] }

/** One page of a source's results. Its groups carry on from the page before: a first group with the last one's id adds to it. */
export type BrowsePage<T> = { groups: BrowseGroup<T>[]; /** There's another page. */ more?: boolean; /** How many results there are in all, when the source knows. */ total?: number }

export type BrowseSource<T> = {
	id: string
	/** Its name: the rail's label or tooltip, and the search's ("Search Lucide"). */
	name: string
	/** A shorter name for a wide rail, when the name is long ("Commons"). */
	short?: string
	/** An icon name for the rail ("lucide:feather"). */
	icon: string
	/** The search field's placeholder, when "Search <name>" won't do. */
	hint?: string
	/** What shows for an empty search when the source lists nothing until you type. */
	idle?: string
	/** Its search is on this device and quick, so it runs as you type; otherwise once typing pauses. */
	local?: boolean
	/** Gets what it needs, once (a set's names, the emoji list), when the browser first shows the source. */
	load?(signal?: AbortSignal): Promise<void>
	/**
	 * Whether the item with this key would be in its list (an icon set's own prefix). With it, the
	 * browser reads a local source's pages on until the chosen item is there, so the grid opens on it.
	 */
	owns?(key: string): boolean
	/** Page `page` (0 and on) of the results for `query`; an empty query is the source's own list. Called after `load`. */
	search(query: string, page: number, signal: AbortSignal): BrowsePage<T> | Promise<BrowsePage<T>>
	/** A result's own page at the source: the menu's "Open on <name>" (or `linkName`). */
	link?(item: T): string | undefined
	/** Where `link` goes, when it isn't the source itself: "Bulbapedia" makes "Open on Bulbapedia". */
	linkName?: string | ((item: T) => string | undefined)
	/** Who made a result and on what terms: Copy attribution, and the credit under Look closer. May ask a server, once. */
	credit?(item: T, signal?: AbortSignal): ItemCredit | undefined | Promise<ItemCredit | undefined>
	/** What else you can do with its results, in their right-click menu (see ./actions). */
	actions?: readonly ItemAction<T>[]
}

/** How many results a page holds, for sources that let the browser choose. */
export const BROWSE_PAGE = 240

/** `next` added to `groups`: its first group joins the last one when they share an id. */
export function addPage<T>(groups: BrowseGroup<T>[], next: BrowseGroup<T>[]): BrowseGroup<T>[] {
	const out = groups.slice()
	for (const g of next) {
		const last = out.at(-1)
		if (last && last.id === g.id) out[out.length - 1] = { ...last, items: [...last.items, ...g.items] }
		else out.push(g)
	}
	return out
}

/** Page `page` of `groups`, `size` results to a page, the groups cut where the page ends. */
export function pageOfGroups<T>(groups: BrowseGroup<T>[], page: number, size = BROWSE_PAGE): BrowsePage<T> {
	const from = page * size
	const to = from + size
	const out: BrowseGroup<T>[] = []
	let at = 0
	for (const g of groups) {
		const end = at + g.items.length
		if (end > from && at < to) out.push({ ...g, items: g.items.slice(Math.max(0, from - at), Math.min(g.items.length, to - at)) })
		at = end
	}
	return { groups: out, more: at > to, total: at }
}

/**
 * A `search` for a list on this device: `rank` runs once per query (the latest is kept) and the
 * browser takes it a page at a time.
 */
export function localPages<T>(rank: (query: string) => BrowseGroup<T>[], size = BROWSE_PAGE): (query: string, page: number) => BrowsePage<T> {
	let last: { query: string; groups: BrowseGroup<T>[] } | null = null
	return (query, page) => {
		const q = query.trim()
		if (!last || last.query !== q || page === 0) last = { query: q, groups: rank(q) }
		return pageOfGroups(last.groups, page, size)
	}
}

/** Calls `fn` once; a failed call is tried again next time. For a source's `load`. */
export function once(fn: (signal?: AbortSignal) => Promise<void>): (signal?: AbortSignal) => Promise<void> {
	let running: Promise<void> | null = null
	return (signal) => {
		running ??= fn(signal).catch((e) => {
			running = null
			throw e
		})
		return running
	}
}

/**
 * A list of sources an app sets once at its root, for one kind of picker (icon sources, …). The
 * picker takes `list()`; `fallback` is what it offers when the app has set none.
 */
export function sourceList<S>(fallback: () => S[]) {
	let set: S[] | null = null
	let defaults: S[] | null = null
	const watchers = new Set<() => void>()
	return {
		set(sources: S[]): void {
			set = [...sources]
			for (const fn of watchers) fn()
		},
		list: (): S[] => set ?? (defaults ??= fallback()),
		/** Calls `fn` when the app's list changes; returns a stop. */
		watch(fn: () => void): () => void {
			watchers.add(fn)
			return () => watchers.delete(fn)
		},
	}
}

/**
 * One way to lay out a browser's results, picked from its View Options menu: tiles of one shape
 * (`aspect`, width over height), or masonry (each result at its own shape, which the browser's
 * `itemAspect` gives). An app registers the ones that suit its results.
 */
export type BrowseView = { id: string; label: string; aspect?: number; masonry?: boolean }
