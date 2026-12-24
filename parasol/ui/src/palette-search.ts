/**
 * The command palette's search and its Recent list (desktop/CommandPalette.svelte).
 * Pure: unit tested in palette-search.test.ts.
 */

export type Searchable = {
	label: string
	group?: string
	aliases?: string[]
	/** More text the row is found by, as its name is, that is never shown (its name in another state). */
	also?: string
}
export type Found<T> = {
	item: T
	/** The alias that matched, when the name and group alone wouldn't have. */
	via?: string
	/** The letters of the name that matched, as [start, end) ranges, for drawing them bold. */
	marks?: [number, number][]
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Finds `word` where a word of a text starts. */
const startPattern = (word: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(word)}`, 'u')
const wordChar = /[\p{L}\p{N}]/u
const DIGIT_0 = 48
const DIGIT_9 = 57
const LOWER_A = 97
const LOWER_Z = 122
const ASCII_END = 128
/** Whether one UTF-16 unit of `text` is a letter or digit, as `wordChar` says; ASCII without the regex. */
function isWordUnit(text: string, at: number): boolean {
	const code = text.charCodeAt(at)
	if (code >= ASCII_END) return wordChar.test(text[at]!)
	const lower = code | 0x20
	return (code >= DIGIT_0 && code <= DIGIT_9) || (lower >= LOWER_A && lower <= LOWER_Z)
}

/** Where the words of `text` start. */
function startsOf(text: string): number[] {
	const starts: number[] = []
	let before = false
	for (let i = 0; i < text.length; i++) {
		const inWord = isWordUnit(text, i)
		if (inWord && !before) starts.push(i)
		before = inWord
	}
	return starts
}

/** Each unit's word in `text`, counted from 0, or -1 between words. */
function wordsOf(text: string): number[] {
	const wordOf: number[] = []
	let w = -1
	let before = false
	for (let i = 0; i < text.length; i++) {
		const inWord = isWordUnit(text, i)
		if (inWord && !before) w++
		wordOf[i] = inWord ? w : -1
		before = inWord
	}
	return wordOf
}

/** Where `word` sits in `text`: at the start of a word if it does anywhere, else first. -1 when it isn't there. */
function indexOfWord(text: string, word: string): number {
	const first = text.indexOf(word)
	for (let at = first; at !== -1; at = text.indexOf(word, at + 1)) if (at === 0 || !isWordUnit(text, at - 1)) return at
	return first
}

/** Whether `word`'s letters are all in `text`, in order: what an initials or fuzzy match needs. */
function inOrder(text: string, word: string): boolean {
	let from = 0
	for (let i = 0; i < word.length; i++) {
		const at = text.indexOf(word[i]!, from)
		if (at === -1) return false
		from = at + 1
	}
	return true
}

/** Above this many letters a name isn't searched by its letters in order: the search could take long. */
const FUZZY_MAX = 200

/**
 * The letters of `word` in `name`, in order, as their positions ("mvf" in "move to flow": m, v, f),
 * or null. Letters may skip ahead inside a word, but a letter in a new word must be that word's
 * first, so "his" doesn't find "hide captions". Both are lower case already.
 */
export function fuzzyMatch(name: string, word: string): number[] | null {
	const text = name
	if (word.length < 2 || text.length > FUZZY_MAX) return null
	const wordOf = wordsOf(text)
	const isStart = (p: number) => wordOf[p]! >= 0 && (p === 0 || wordOf[p - 1] === -1)
	// A failed (letter, from, word) is never tried twice; `current` runs from -2, hence the offset.
	const words = startsOf(text).length + 2
	const failed = new Set<number>()
	const go = (i: number, from: number, current: number): number[] | null => {
		if (i === word.length) return []
		const key = (i * (text.length + 1) + from) * words + current + 2
		if (failed.has(key)) return null
		for (let p = from; p < text.length; p++) {
			if (text[p] !== word[i]) continue
			if (wordOf[p] !== current && !isStart(p)) continue
			const rest = go(i + 1, p + 1, wordOf[p]!)
			if (rest) return [p, ...rest]
		}
		failed.add(key)
		return null
	}
	return go(0, 0, -2)
}

/** Positions and ranges as sorted, merged [start, end) ranges. */
function merge(spans: [number, number][]): [number, number][] {
	const out: [number, number][] = []
	for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
		const last = out.at(-1)
		if (last && a <= last[1]) last[1] = Math.max(last[1], b)
		else out.push([a, b])
	}
	return out
}

/**
 * How well a row matches, best first (the match tiers of the search audit, 2026-10-29):
 * the name is the search; an alias is the search ("publish" finds Publish, then Go live, whose
 * keyword it is); the name starts with it; a later word of the name starts with each word,
 * or the search is the name's initials ("rm" Reader mode, "nw" New workflow); the name has it
 * inside a word; it is in the group, an alias or `also`; the name has its letters in order.
 */
export const TIER = { exact: 0, alias: 1, start: 2, word: 3, inside: 4, other: 5, fuzzy: 6 } as const
export type Tier = (typeof TIER)[keyof typeof TIER]

/** A word this short is found only where a word starts: one letter ("f" doesn't find Workflows) or two ("to" doesn't find History). */
const INSIDE_FROM = 3

/**
 * Where `word`'s letters are the name's initials, in order from the first word ("rm" in "reader
 * mode", "nw" in "new workflow", "ts" in "take a screenshot"), or null.
 */
export function initialsMatch(name: string, word: string): number[] | null {
	if (word.length < 2) return null
	const text = name
	const startsAt = startsOf(text)
	if (startsAt.length < 2 || word.length > startsAt.length || text[startsAt[0]!] !== word[0]) return null
	const got: number[] = []
	for (const p of startsAt) if (text[p] === word[got.length]) if (got.push(p) === word.length) return got
	return null
}

export type SearchOptions<T> = {
	/** Rows found by their name only (what's on a page), never by their group. */
	byName?: (item: T) => boolean
	/** How often a row was run (`useCounts`): of rows that match as well, the more used comes first. */
	uses?: (item: T) => number
	/** Rows that go after the others that match as well: a Settings page after the commands you can run. */
	after?: (item: T) => boolean
	/** At most this many rows, the best (the first, for an empty search): the same as slicing the whole answer, without ranking what's cut. */
	limit?: number
}

/**
 * A row's text in lower case, read once and kept while its label, group, `also` and aliases stay
 * the same. Only what a key needs again is kept; word starts are worked out per match.
 */
type Prepared = {
	item: Searchable
	label: string
	group: string | undefined
	also: string | undefined
	/** The aliases as given, and a copy to tell when the same list was changed in place. */
	aliasList: readonly string[] | undefined
	aliases: readonly string[]
	text: string
	alsoText: string
	groupText: string
	aliasTexts: readonly string[]
}

/**
 * Work done by `search` since the page loaded, for the tests that hold it to a budget: rows read
 * and lowered (`prepared`), rows given the quick check (`screened`) and rows matched word by word
 * (`scored`).
 */
export const searchWork = { prepared: 0, screened: 0, scored: 0 }

const NONE: readonly string[] = Object.freeze([])

/**
 * A list's rows prepared (a hole where the list has one), the lower case of the groups and
 * aliases it repeats, and what its last search left: its words and the rows that passed the quick
 * check for them. A search whose every last word is inside one of its own words checks only those
 * rows (and any that changed), since a row that fails a word fails any word holding it.
 */
type ListState = { rows: (Prepared | undefined)[]; lower: Map<string, string>; words?: string[]; passed?: number[] }
const lists = new WeakMap<readonly Searchable[], ListState>()
/** The list searched last: a new list that keeps its rows in place (more rows added after them) reads only the new ones. */
let latest: WeakRef<ListState> | undefined

function lowered(state: ListState, text: string | undefined): string {
	if (!text) return ''
	let got = state.lower.get(text)
	if (got === undefined) state.lower.set(text, (got = text.toLowerCase()))
	return got
}

function prepare(state: ListState, item: Searchable): Prepared {
	searchWork.prepared++
	const aliases = item.aliases?.length ? [...item.aliases] : NONE
	return {
		item,
		label: item.label,
		group: item.group,
		also: item.also,
		aliasList: item.aliases,
		aliases,
		text: item.label.toLowerCase(),
		alsoText: (item.also ?? '').toLowerCase(),
		groupText: lowered(state, item.group),
		aliasTexts: aliases.length ? aliases.map((a) => lowered(state, a)) : NONE,
	}
}

function isFresh(prepared: Prepared | undefined, item: Searchable): prepared is Prepared {
	if (!prepared || prepared.item !== item || prepared.label !== item.label || prepared.group !== item.group || prepared.also !== item.also) return false
	const list = item.aliases
	if (list !== prepared.aliasList) return false
	if (!list?.length) return !prepared.aliases.length
	if (list.length !== prepared.aliases.length) return false
	for (let i = 0; i < list.length; i++) if (list[i] !== prepared.aliases[i]) return false
	return true
}

/** The list's prepared rows, and the indexes of rows that changed since its last search (null for a list not seen before). */
function prepareList(items: readonly Searchable[]): { state: ListState; changed: number[] | null } {
	const known = lists.get(items)
	if (!known || known.rows.length !== items.length) {
		const before = latest?.deref()
		const state: ListState = { rows: [], lower: new Map() }
		// `map` skips a sparse list's holes, as the search does.
		state.rows = items.map((item, i) => {
			const kept = before?.rows[i]
			return isFresh(kept, item) ? kept : prepare(state, item)
		})
		lists.set(items, state)
		latest = new WeakRef(state)
		return { state, changed: null }
	}
	latest = new WeakRef(known)
	const changed: number[] = []
	for (let i = 0; i < items.length; i++) {
		if (!(i in items)) {
			known.rows[i] = undefined
			continue
		}
		if (isFresh(known.rows[i], items[i]!)) continue
		known.rows[i] = prepare(known, items[i]!)
		changed.push(i)
	}
	return { state: known, changed }
}

/**
 * Lets go of what `search` kept for `items`, as if it had never searched them: for a list that
 * lives on after its search is done (a palette's `finds` once the palette closes).
 */
export function forgetSearch(items: readonly Searchable[]): void {
	const state = lists.get(items)
	if (!state) return
	lists.delete(items)
	if (latest?.deref() === state) latest = undefined
}

/** Whether each of `before` is inside one of `now`, so what fails `before` fails `now`. */
const narrows = (before: readonly string[], now: readonly string[]) => before.every((old) => now.some((w) => w.includes(old)))

/** Sorted indexes in either list, each once. */
function union(a: readonly number[], b: readonly number[]): number[] {
	if (!b.length) return a as number[]
	const out: number[] = []
	let i = 0
	let j = 0
	while (i < a.length || j < b.length) {
		const next = j >= b.length || (i < a.length && a[i]! < b[j]!) ? a[i++]! : b[j++]!
		if (out.at(-1) !== next) out.push(next)
	}
	return out
}

/** A word of the search: the text, whether it is short, and its word-start pattern, made when first needed. */
type Word = { text: string; short: boolean; pattern?: RegExp }

const NOT_ASCII = /[^\x00-\x7f]/
/** Whether a word of `text` starts with `word`: by hand for ASCII text, where the pattern's letters are the units'. */
function startsIn(text: string, word: Word): boolean {
	let at = text.indexOf(word.text)
	if (at === -1) return false
	if (NOT_ASCII.test(text)) return (word.pattern ??= startPattern(word.text)).test(text)
	for (; at !== -1; at = text.indexOf(word.text, at + 1)) if (at === 0 || !isWordUnit(text, at - 1)) return true
	return false
}

/** Whether `also` or the group finds `word`: a short word where a word starts, a longer one anywhere. */
const inOther = (text: string, word: Word) => (word.short ? startsIn(text, word) : text.includes(word.text))

/** Whether a row could match every word at all: in its text, or by the letters of its name in order. */
function couldMatchAll(row: Prepared, words: readonly string[]): boolean {
	for (const word of words) {
		if (row.text.includes(word) || row.alsoText.includes(word) || row.groupText.includes(word) || (word.length > 1 && inOrder(row.text, word))) continue
		if (!row.aliasTexts.some((a) => a.includes(word))) return false
	}
	return true
}

type Scored<T> = Found<T> & { tier: number; loose: number; late: number; used: number; at: number }
const byRank = <T>(a: Scored<T>, b: Scored<T>) => a.tier - b.tier || a.late - b.late || a.loose - b.loose || b.used - a.used || a.at - b.at
/** One bucket for each tier, early and late. */
const BUCKETS = (TIER.fuzzy + 1) * 2

/** The rows best first: by bucket, sorting only a bucket whose rows differ by more than their order. */
function rank<T>(scored: Scored<T>[], limit: number | undefined): Scored<T>[] {
	// A use count that isn't a number can't be ranked by bucket the same way: sort the lot.
	if (scored.some((s) => typeof s.used !== 'number' || Number.isNaN(s.used))) return scored.sort(byRank)
	const buckets: Scored<T>[][] = Array.from({ length: BUCKETS }, (): Scored<T>[] => [])
	for (const s of scored) buckets[s.tier * 2 + s.late]!.push(s)
	const out: Scored<T>[] = []
	for (const bucket of buckets) {
		if (limit !== undefined && limit >= 0 && out.length >= limit) break
		const first = bucket[0]
		if (first && bucket.some((s) => s.loose !== first.loose || s.used !== first.used)) bucket.sort(byRank)
		for (const s of bucket) out.push(s)
	}
	return out
}

/**
 * Every word must be found: in the name, in the group (unless `byName` says the row is found by
 * its name only, as what's on a page is), in `also`, or at the start of a word of an alias. A word
 * under three letters is found only where a word starts (or as the name's initials). Rows rank by
 * `TIER`; inside a tier, rows marked `after` go last, then fuzzy rows whose letters start more of
 * the name's words come first, then the more used (`uses`), then the given order. Each found row
 * says which letters of its name matched.
 *
 * Each row's text is read once and kept until the row changes (or `forgetSearch`), and a search
 * that only adds to the last one on the same list checks only the rows the last one could have found.
 */
export function search<T extends Searchable>(items: readonly T[], query: string, options: SearchOptions<T> | ((item: T) => boolean) = {}): Found<T>[] {
	const { byName = () => false, uses, after, limit } = typeof options === 'function' ? { byName: options } : options
	const words = query.toLowerCase().split(/\s+/).filter(Boolean)
	if (!words.length) return (limit === undefined ? items : items.slice(0, limit)).map((item) => ({ item }))
	const whole = words.join(' ')
	const plan: Word[] = words.map((text) => ({ text, short: text.length < INSIDE_FROM }))
	const { state, changed } = prepareList(items)
	const narrowed = changed && state.words && state.passed && narrows(state.words, words) ? union(state.passed, changed) : null
	// Kept again only once this search finishes: a callback that throws mustn't leave a changed row out of the next.
	state.words = state.passed = undefined
	const count = narrowed ? narrowed.length : items.length
	const passed: number[] = []
	const scored: Scored<T>[] = []
	searchWork.screened += count
	for (let n = 0; n < count; n++) {
		const at = narrowed ? narrowed[n]! : n
		const row = state.rows[at]
		if (!row || !couldMatchAll(row, words)) continue
		passed.push(at)
		searchWork.scored++
		const item = items[at]!
		const name = row.text
		const inGroup = !byName(item)
		let via: string | undefined
		let tier: number = TIER.word
		let loose = 0
		const spans: [number, number][] = []
		let found = true
		for (const w of plan) {
			const inName = indexOfWord(name, w.text)
			const atStart = inName !== -1 && (inName === 0 || !isWordUnit(name, inName - 1))
			if (atStart || (inName !== -1 && !w.short)) {
				spans.push([inName, inName + w.text.length])
				if (!atStart) tier = Math.max(tier, TIER.inside)
				continue
			}
			if (inOther(row.alsoText, w) || (inGroup && inOther(row.groupText, w))) {
				tier = Math.max(tier, TIER.other)
				continue
			}
			const alias = row.aliasTexts.findIndex((a) => startsIn(a, w))
			if (alias !== -1) {
				via ??= row.aliases[alias]
				tier = Math.max(tier, TIER.other)
				continue
			}
			// The name's initials are as good as a word start.
			const firsts = initialsMatch(name, w.text)
			const letters = firsts ?? (w.short ? null : fuzzyMatch(name, w.text))
			if (!letters) {
				found = false
				break
			}
			if (!firsts) {
				tier = TIER.fuzzy
				// Fewer letters away from a word's start is the closer match.
				loose += 1 + letters.filter((p) => p > 0 && isWordUnit(name, p - 1)).length / 100
			}
			for (const p of letters) spans.push([p, p + 1])
		}
		if (!found) continue
		const late = after?.(item) ? 1 : 0
		// A late row's aliases are its search words (a Settings page's), never as good as its name.
		if (name === whole) tier = TIER.exact
		else if (!late && row.aliasTexts.includes(whole)) tier = TIER.alias
		else if (name.startsWith(whole)) tier = TIER.start
		const marks = spans.length ? merge(spans) : undefined
		scored.push({ item, via: name === whole ? undefined : via, marks, tier, loose, late, used: uses?.(item) ?? 0, at })
	}
	state.words = words
	state.passed = passed
	const ranked = rank(scored, limit)
	return (limit === undefined ? ranked : ranked.slice(0, limit)).map(({ item, via, marks }) => ({ item, ...(via ? { via } : {}), ...(marks ? { marks } : {}) }))
}

/** `label` cut into runs, each marked or not, for drawing the matched letters bold. */
export function markRuns(label: string, marks: readonly [number, number][] | undefined): { text: string; hit: boolean }[] {
	if (!marks?.length) return [{ text: label, hit: false }]
	const out: { text: string; hit: boolean }[] = []
	let at = 0
	for (const [a, b] of marks) {
		const start = Math.min(Math.max(a, at), label.length)
		const end = Math.min(b, label.length)
		if (start > at) out.push({ text: label.slice(at, start), hit: false })
		if (end > start) out.push({ text: label.slice(start, end), hit: true })
		at = Math.max(at, end)
	}
	if (at < label.length) out.push({ text: label.slice(at), hit: false })
	return out
}

/** The ids run from the palette lately, the latest first, kept between visits. */
export function recentIds(storage: Pick<Storage, 'getItem'> | undefined, key: string): string[] {
	try {
		const got: unknown = JSON.parse(storage?.getItem(key) ?? '[]')
		return Array.isArray(got) ? got.filter((id): id is string => typeof id === 'string') : []
	} catch {
		return []
	}
}

/** Puts `id` at the front of the recent ids and saves the latest `keep` of them. */
export function noteRecent(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, key: string, id: string, keep = 12): string[] {
	const next = [id, ...recentIds(storage, key).filter((x) => x !== id)].slice(0, keep)
	try {
		storage?.setItem(key, JSON.stringify(next))
	} catch {
		// Storage is full or off: recents just don't carry over.
	}
	return next
}

/** How many times each id was run from the palette, kept beside the recent ids (under `<key>:uses`). */
export function useCounts(storage: Pick<Storage, 'getItem'> | undefined, key: string): Record<string, number> {
	try {
		const got: unknown = JSON.parse(storage?.getItem(`${key}:uses`) ?? '{}')
		if (!got || typeof got !== 'object' || Array.isArray(got)) return {}
		return Object.fromEntries(Object.entries(got).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0))
	} catch {
		return {}
	}
}

/** Counts one more run of `id` and saves the counts of the `keep` most used ids (`id` among them). */
export function noteUse(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, key: string, id: string, keep = 50): Record<string, number> {
	const counts = useCounts(storage, key)
	counts[id] = (counts[id] ?? 0) + 1
	// The one just run wins a tie, so a new id is never the one dropped when the list is full.
	const next = Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1] || +(b[0] === id) - +(a[0] === id)).slice(0, keep))
	try {
		storage?.setItem(`${key}:uses`, JSON.stringify(next))
	} catch {
		// Storage is full or off: the counts just don't carry over.
	}
	return next
}

/** Ids by how often they were run, most first; a tie goes to the one run more lately (its place in `recent`). */
export function mostUsedIds(counts: Record<string, number>, recent: readonly string[] = []): string[] {
	const lately = (id: string) => {
		const i = recent.indexOf(id)
		return i < 0 ? Infinity : i
	}
	return Object.keys(counts).sort((a, b) => counts[b] - counts[a] || lately(a) - lately(b))
}
