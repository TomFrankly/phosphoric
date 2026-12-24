/**
 * The palette search's rules written plainly, for tests and timing only (no app code imports it):
 * every row is read from scratch on every call, with nothing prepared or kept. `search` in
 * palette-search.ts must give exactly what `referenceSearch` gives for any rows and any query
 * (palette-search.reference.test.ts), and is timed against it by
 * packages/ui/scripts/palette-search-bench.mjs. Also here: `paletteRows`, a fixed set of
 * made-up rows of any size for both.
 */
import type { Found, SearchOptions, Searchable } from './palette-search'

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const starts = (text: string, word: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(word)}`, 'u').test(text)
const wordChar = /[\p{L}\p{N}]/u
function indexOfWord(text: string, word: string): number {
	for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) if (at === 0 || !wordChar.test(text[at - 1]!)) return at
	return text.indexOf(word)
}

export function referenceFuzzyMatch(name: string, word: string): number[] | null {
	if (word.length < 2 || name.length > 200) return null
	const wordOf: number[] = []
	const isStart: boolean[] = []
	let w = -1
	for (let i = 0; i < name.length; i++) {
		const inWord = wordChar.test(name[i]!)
		isStart[i] = inWord && (i === 0 || !wordChar.test(name[i - 1]!))
		if (isStart[i]) w++
		wordOf[i] = inWord ? w : -1
	}
	const failed = new Set<string>()
	const go = (i: number, from: number, current: number): number[] | null => {
		if (i === word.length) return []
		const key = `${i},${from},${current}`
		if (failed.has(key)) return null
		for (let p = from; p < name.length; p++) {
			if (name[p] !== word[i]) continue
			if (wordOf[p] !== current && !isStart[p]) continue
			const rest = go(i + 1, p + 1, wordOf[p]!)
			if (rest) return [p, ...rest]
		}
		failed.add(key)
		return null
	}
	return go(0, 0, -2)
}

function merge(spans: [number, number][]): [number, number][] {
	const out: [number, number][] = []
	for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
		const last = out.at(-1)
		if (last && a <= last[1]) last[1] = Math.max(last[1], b)
		else out.push([a, b])
	}
	return out
}

const TIER = { exact: 0, alias: 1, start: 2, word: 3, inside: 4, other: 5, fuzzy: 6 } as const
const INSIDE_FROM = 3

export function referenceInitialsMatch(name: string, word: string): number[] | null {
	if (word.length < 2) return null
	const startsAt: number[] = []
	for (let i = 0; i < name.length; i++) if (wordChar.test(name[i]!) && (i === 0 || !wordChar.test(name[i - 1]!))) startsAt.push(i)
	if (startsAt.length < 2 || name[startsAt[0]!] !== word[0]) return null
	const got: number[] = []
	for (const p of startsAt) if (name[p] === word[got.length]) if (got.push(p) === word.length) return got
	return null
}

export function referenceSearch<T extends Searchable>(items: readonly T[], query: string, options: SearchOptions<T> | ((item: T) => boolean) = {}): Found<T>[] {
	const { byName = () => false, uses, after } = typeof options === 'function' ? { byName: options } : options
	const words = query.toLowerCase().split(/\s+/).filter(Boolean)
	if (!words.length) return items.map((item) => ({ item }))
	const whole = words.join(' ')
	const scored: (Found<T> & { tier: number; loose: number; late: number; used: number; at: number })[] = []
	items.forEach((item, at) => {
		const name = item.label.toLowerCase()
		const others = [item.also ?? '', byName(item) ? '' : (item.group ?? '')].map((t) => t.toLowerCase()).filter(Boolean)
		let via: string | undefined
		let tier: number = TIER.word
		let loose = 0
		const spans: [number, number][] = []
		for (const w of words) {
			const short = w.length < INSIDE_FROM
			const inName = indexOfWord(name, w)
			const atStart = inName !== -1 && (inName === 0 || !wordChar.test(name[inName - 1]!))
			if (atStart || (inName !== -1 && !short)) {
				spans.push([inName, inName + w.length])
				if (!atStart) tier = Math.max(tier, TIER.inside)
				continue
			}
			if (others.some((t) => (short ? starts(t, w) : t.includes(w)))) {
				tier = Math.max(tier, TIER.other)
				continue
			}
			const alias = item.aliases?.find((a) => starts(a.toLowerCase(), w))
			if (alias) {
				via ??= alias
				tier = Math.max(tier, TIER.other)
				continue
			}
			const firsts = referenceInitialsMatch(name, w)
			const letters = firsts ?? (short ? null : referenceFuzzyMatch(name, w))
			if (!letters) return
			if (!firsts) {
				tier = TIER.fuzzy
				loose += 1 + letters.filter((p) => p > 0 && wordChar.test(name[p - 1]!)).length / 100
			}
			for (const p of letters) spans.push([p, p + 1])
		}
		const late = after?.(item) ? 1 : 0
		if (name === whole) tier = TIER.exact
		else if (!late && item.aliases?.some((a) => a.toLowerCase() === whole)) tier = TIER.alias
		else if (name.startsWith(whole)) tier = TIER.start
		const marks = spans.length ? merge(spans) : undefined
		scored.push({ item, via: name === whole ? undefined : via, marks, tier, loose, late, used: uses?.(item) ?? 0, at })
	})
	return scored
		.sort((a, b) => a.tier - b.tier || a.late - b.late || a.loose - b.loose || b.used - a.used || a.at - b.at)
		.map(({ item, via, marks }) => ({ item, ...(via ? { via } : {}), ...(marks ? { marks } : {}) }))
}

export type PaletteRow = Searchable & { id: string }

const PLACES = ['Alaska', 'Alabama', 'Arkansas', 'Kansas', 'Nebraska', 'Oklahoma', 'Lakeside', 'Salt Lake', 'Saskatoon', 'Casablanca', 'Malaga', 'Kassel', 'Zürich', 'Málaga', 'Straße', 'İzmir', 'Øresund', 'Ōsaka', '東京']
const WORDS = ['open', 'new', 'report', 'map', 'sales', 'trip', 'notes', 'photo', 'draft', 'export', 'archive', 'a', 'to', 'and', 'of', 'the', 'plan', 'budget', 'flight', 'hotel', 'list', 'work', '2026', 'q3', 'v2', 'mode', 'view', 'set', 'show', 'hide']
const GROUPS = ['Places', 'Documents', 'Trips', 'Works', 'Settings', 'Go to', 'Recent files']
const ALIASES = ['last frontier', 'northern', 'travel', 'go', 'print', 'share', 'copy link', 'c++', 'state']

/**
 * `count` made-up rows, the same on every call: names of one to four words (places, common words,
 * some letters outside ASCII), each in a group, some with aliases or another name.
 */
export function paletteRows(count: number): PaletteRow[] {
	let seed = 11
	const next = (below: number) => ((seed = (seed * 16807) % 2147483647), seed % below)
	const pick = <V>(list: readonly V[]) => list[next(list.length)]!
	return Array.from({ length: count }, (_, at) => {
		const words = Array.from({ length: 1 + next(4) }, () => (next(3) ? pick(WORDS) : pick(PLACES)))
		const label = words.map((w, i) => (i === 0 ? w[0]!.toUpperCase() + w.slice(1) : w)).join(next(5) ? ' ' : ' – ')
		const row: PaletteRow = { id: `r${at}`, label, group: pick(GROUPS) }
		if (!next(6)) row.aliases = [pick(ALIASES), ...(next(2) ? [pick(ALIASES)] : [])]
		if (!next(10)) row.also = `${pick(WORDS)} ${pick(PLACES)}`
		return row
	})
}
