/**
 * Searching one source a page at a time, for a picker's grid. Call it while a component starts:
 *
 *   const b = browse({ source: () => current, query: () => query, key: (it) => it.id, chosen: () => value?.id, noun: ['icon', 'icons'] })
 *   <SourceGrid groups={b.groups} version={b.version} more={b.more} onmore={b.next} … />
 *
 * A local source is searched as you type, a remote one once typing pauses; a newer search cancels
 * the one before. `next` adds the following page. With nothing typed, a local source's pages are
 * read on until the chosen item is in them (when the source `owns` it), so the grid can open on it.
 */
import { announce } from '../announce'
import { addPage, type BrowseGroup, type BrowseSource } from './model'

export type Browse<T> = {
	readonly groups: BrowseGroup<T>[]
	/** Bumped for each new list (not for a page added to it): the grid starts over at the top. */
	readonly version: number
	/** The first page is loading. */
	readonly busy: boolean
	/** There's another page. */
	readonly more: boolean
	/** The next page is loading. */
	readonly loadingMore: boolean
	/** Why the first page failed, or why the next one did (the results so far stay). */
	readonly error: Error | null
	readonly moreError: string | null
	readonly total: number | undefined
	/** Adds the next page. */
	next(): void
	/** Tries again what failed: the next page, or else the search. */
	retry(): void
	/** Searches again from the first page (the source's list changed). */
	refresh(): void
}

const MAX_PAGES_TO_CHOSEN = 40

export function browse<T>(o: {
	source: () => BrowseSource<T> | undefined
	query: () => string
	/** A result's key; with `chosen`, the pages are read on to the chosen one. */
	key?: (item: T) => string
	chosen?: () => string | null | undefined
	/** What one result is called, for the count read out: ['icon', 'icons']. */
	noun?: () => [string, string]
	/** How long typing must pause before a remote source is asked. */
	delay?: number
}): Browse<T> {
	let groups = $state.raw<BrowseGroup<T>[]>([])
	let version = $state(0)
	let busy = $state(false)
	let more = $state(false)
	let loadingMore = $state(false)
	let error = $state.raw<Error | null>(null)
	let moreError = $state<string | null>(null)
	let total = $state<number | undefined>(undefined)
	let tries = $state(0)
	let run: { ac: AbortController; source: BrowseSource<T>; query: string; page: number } | null = null

	const has = (list: BrowseGroup<T>[], k: string) => list.some((g) => g.items.some((it) => o.key!(it) === k))
	const say = (n: number) => {
		const [one, many] = o.noun?.() ?? ['result', 'results']
		announce(n ? `${n} ${n === 1 ? one : many}` : `No ${many}`)
	}

	$effect(() => {
		const source = o.source()
		const query = o.query().trim()
		void tries
		if (!source) {
			groups = []
			more = false
			return
		}
		const ac = new AbortController()
		const r = (run = { ac, source, query, page: 0 })
		error = null
		moreError = null
		loadingMore = false
		let loaded = false
		let sayLater: ReturnType<typeof setTimeout> | undefined
		const go = async () => {
			try {
				if (source.load) {
					busy = true
					await source.load(ac.signal)
				}
				loaded = true
				let page = await source.search(query, 0, ac.signal)
				let list = page.groups
				// Open on the chosen item: a local list is read on until it's there.
				const chosen = !query && source.local && o.key ? o.chosen?.() : null
				const want = chosen && source.owns?.(chosen) ? chosen : null
				while (want && page.more && !has(list, want) && r.page < MAX_PAGES_TO_CHOSEN) {
					page = await source.search(query, ++r.page, ac.signal)
					list = addPage(list, page.groups)
				}
				if (ac.signal.aborted) return
				groups = list
				more = !!page.more
				total = page.total
				busy = false
				version++
				if (query) {
					const n = page.total ?? list.reduce((s, g) => s + g.items.length, 0)
					sayLater = setTimeout(() => say(n), source.local ? 350 : 0)
				}
			} catch (e) {
				if (ac.signal.aborted) return
				groups = []
				more = false
				busy = false
				version++
				error = e instanceof Error ? e : new Error(loaded ? 'The search didn’t work.' : 'This source didn’t load.')
			}
		}
		const t = setTimeout(go, source.local || !query ? 0 : (o.delay ?? 300))
		if (!source.local && query) busy = true
		return () => {
			clearTimeout(t)
			clearTimeout(sayLater)
			ac.abort()
		}
	})

	async function next() {
		const r = run
		if (!r || !more || busy || loadingMore || error || moreError) return
		loadingMore = true
		try {
			const page = await r.source.search(r.query, r.page + 1, r.ac.signal)
			if (r.ac.signal.aborted || run !== r) return
			r.page++
			groups = addPage(groups, page.groups)
			more = !!page.more
			total = page.total ?? total
		} catch (e) {
			if (r.ac.signal.aborted || run !== r) return
			moreError = e instanceof Error ? e.message : 'The next page didn’t load.'
		} finally {
			if (run === r) loadingMore = false
		}
	}

	return {
		get groups() {
			return groups
		},
		get version() {
			return version
		},
		get busy() {
			return busy
		},
		get more() {
			return more
		},
		get loadingMore() {
			return loadingMore
		},
		get error() {
			return error
		},
		get moreError() {
			return moreError
		},
		get total() {
			return total
		},
		next: () => void next(),
		retry: () => {
			if (moreError && !error) {
				moreError = null
				void next()
			} else tries++
		},
		refresh: () => void tries++,
	}
}
