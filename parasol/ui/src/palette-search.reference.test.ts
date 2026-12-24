// `search` against the plain reference (palette-search.reference.ts): the same rows, in the same
// order, with the same marks and aliases, for random rows and random typing, while rows change
// between keys. Then the work a search over many rows may do.
import { describe, expect, it } from 'vitest'
import { forgetSearch, fuzzyMatch, initialsMatch, search, searchWork, type SearchOptions, type Searchable } from './palette-search'
import { paletteRows, referenceFuzzyMatch, referenceInitialsMatch, referenceSearch } from './palette-search.reference'

type Row = Searchable & { id: number }

/** A fixed random walk, so a failure can be run again. */
function random(seed: number) {
	let state = seed
	const next = (below: number) => ((state = (state * 16807) % 2147483647), state % below)
	const pick = <V>(list: readonly V[]) => list[next(list.length)]!
	return { next, pick }
}

// Few letters, so rows and queries meet often; with letters outside ASCII (two units, lower case
// longer than upper, combining marks), digits, punctuation and pattern characters.
const UNITS = ['a', 'b', 'c', 'd', 'e', 'A', 'B', 'E', '1', '2', ' ', ' ', ' ', '-', '.', '(', '+', '?', '*', '[', '\\', 'é', 'É', 'ß', 'İ', 'Σ', 'ς', 'ǅ', 'é', '東', '😀', '𝐀', '𝐚', ' ', '_', '…']
type Rand = ReturnType<typeof random>
const text = (r: Rand, most: number) => Array.from({ length: r.next(most + 1) }, () => r.pick(UNITS)).join('')

function makeRow(r: Rand, id: number): Row {
	const row: Row = { id, label: text(r, 14) }
	if (r.next(3)) row.group = text(r, 8)
	if (!r.next(3)) row.aliases = Array.from({ length: 1 + r.next(3) }, () => text(r, 8))
	if (!r.next(4)) row.also = text(r, 10)
	return row
}

/** Some text out of a row, so most queries find something. */
function partOf(r: Rand, row: Row): string {
	const source = r.pick([row.label, row.label, row.group ?? '', row.also ?? '', ...(row.aliases ?? [])])
	const from = r.next(source.length + 1)
	return source.slice(from, from + 1 + r.next(6))
}

function nextQuery(r: Rand, rows: readonly Row[], last: string): string {
	switch (r.next(9)) {
		case 0:
			return last
		case 1:
		case 2:
			return last + r.pick(UNITS)
		case 3:
			return last.slice(0, -1)
		case 4:
			return rows.length ? `${last} ${partOf(r, r.pick(rows))}` : `${last} ${text(r, 3)}`
		case 5:
			return r.pick(['', ' ', '  \t'])
		case 6:
			return text(r, 5)
		case 7:
			return r.next(2) ? last.toUpperCase() : last.slice(1)
		default:
			return rows.length ? partOf(r, r.pick(rows)) : ''
	}
}

/** Changes rows the way an app might between keys: in place, swapped, added, removed. */
function change(r: Rand, rows: Row[], made: { id: number }): Row[] {
	if (!rows.length) return [makeRow(r, made.id++)]
	const row = r.pick(rows)
	switch (r.next(8)) {
		case 0:
			row.label = text(r, 14)
			return rows
		case 1:
			if (row.aliases) row.aliases[0] = text(r, 8)
			else row.group = text(r, 8)
			return rows
		case 2:
			rows[r.next(rows.length)] = makeRow(r, made.id++)
			return rows
		case 3:
			rows.push(makeRow(r, made.id++))
			return rows
		case 4:
			rows.splice(r.next(rows.length), 1)
			return rows
		case 5:
			return [...rows].reverse()
		case 6:
			row.also = r.next(2) ? undefined : text(r, 10)
			return rows
		default:
			return rows.filter(() => r.next(4) > 0)
	}
}

function randomOptions(r: Rand): SearchOptions<Row> | ((row: Row) => boolean) | undefined {
	const mod = 2 + r.next(4)
	const byName = (row: Row) => row.id % mod === 0
	switch (r.next(5)) {
		case 0:
			return undefined
		case 1:
			return byName
		default: {
			const counts = r.next(2) ? new Map<number, number>() : null
			const options: SearchOptions<Row> = {}
			if (r.next(2)) options.byName = byName
			if (counts) options.uses = (row) => counts.get(row.id) ?? row.id % 3
			if (r.next(2)) options.after = (row) => row.id % 4 === 1
			return options
		}
	}
}

describe('search gives what the reference gives', () => {
	it('for random rows and random typing, as rows change between keys', () => {
		let compared = 0
		for (let seed = 1; seed <= 300; seed++) {
			const r = random(seed)
			const made = { id: 0 }
			let rows = Array.from({ length: r.next(40) }, () => makeRow(r, made.id++))
			let query = ''
			for (let key = 0; key < 25; key++) {
				if (!r.next(4)) rows = change(r, rows, made)
				query = nextQuery(r, rows, query)
				const options = randomOptions(r)
				expect(search(rows, query, options), `seed ${seed}, key ${key}, “${query}”`).toStrictEqual(referenceSearch(rows, query, options))
				compared++
			}
		}
		expect(compared).toBe(300 * 25)
	})

	it('for queries typed a letter at a time and back', () => {
		const rows = paletteRows(3000)
		const typed = ['alaska', 'sal lake', 'nw rep', 'kansas 2026', 'op ala', 'zür', 'i̇zmir', 'east']
		for (const phrase of typed) {
			const steps = [...Array.from({ length: phrase.length }, (_, i) => phrase.slice(0, i + 1)), ...Array.from({ length: phrase.length }, (_, i) => phrase.slice(0, phrase.length - i - 1))]
			for (const query of steps) expect(search(rows, query), query).toStrictEqual(referenceSearch(rows, query))
		}
	})

	it('for a limit, as the first rows of the whole answer', () => {
		const rows = paletteRows(2000)
		const uses = (row: { id: string }) => Number(row.id.slice(1)) % 7
		for (const query of ['a', 'ala', 'kas', 'op', 'x']) {
			for (const limit of [0, 1, 5, 50, 5000, -3, Number.NaN]) {
				const want = referenceSearch(rows, query, { uses }).slice(0, limit)
				expect(search(rows, query, { uses, limit }), `${query} ${limit}`).toStrictEqual(want)
			}
		}
	})

	it('after a callback threw part way through a search', () => {
		const rows = [{ label: 'alpha one' }, { label: 'zzz' }, { label: 'alabama' }]
		search(rows, 'al')
		rows[1]!.label = 'alps'
		const throws = () => {
			throw new Error('uses')
		}
		expect(() => search(rows, 'alp', { uses: throws })).toThrow('uses')
		expect(search(rows, 'alps')).toStrictEqual(referenceSearch(rows, 'alps'))
		expect(search(rows, 'alps').map((f) => f.item)).toEqual([rows[1]])
	})

	it('for a list with holes, which are skipped', () => {
		const rows: Row[] = [{ id: 0, label: 'Alaska' }, { id: 1, label: 'Alabama' }]
		rows[4] = { id: 4, label: 'Salt Lake' }
		for (const query of ['', 'al', 'ala', 'alas', 'lake']) expect(search(rows, query), query).toStrictEqual(referenceSearch(rows, query))
		rows[2] = { id: 2, label: 'Alaska trip' }
		expect(search(rows, 'alask')).toStrictEqual(referenceSearch(rows, 'alask'))
		delete rows[0]
		expect(search(rows, 'alaska')).toStrictEqual(referenceSearch(rows, 'alaska'))
	})

	it('for a limit on an empty search, as the first rows', () => {
		const rows = paletteRows(20)
		for (const query of ['', '  ']) for (const limit of [0, 3, 50, -2]) expect(search(rows, query, { limit })).toStrictEqual(referenceSearch(rows, query).slice(0, limit))
	})

	it('when a use count is not a number', () => {
		const rows = paletteRows(500)
		const uses = (row: { id: string }) => (Number(row.id.slice(1)) % 5 === 0 ? Number.NaN : Number(row.id.slice(1)) % 3)
		for (const query of ['a', 'ala', 'op']) expect(search(rows, query, { uses })).toStrictEqual(referenceSearch(rows, query, { uses }))
	})

	it('for initials and letters in order', () => {
		const r = random(99)
		for (let i = 0; i < 3000; i++) {
			const name = text(r, 20).toLowerCase()
			const word = r.next(2) ? text(r, 4).toLowerCase() : partOf(r, { id: 0, label: name }).replace(/\s/g, '')
			expect(fuzzyMatch(name, word), `${name} / ${word}`).toEqual(referenceFuzzyMatch(name, word))
			expect(initialsMatch(name, word), `${name} / ${word}`).toEqual(referenceInitialsMatch(name, word))
		}
	})
})

// The work typing over many rows may do. It lives beside the search, not in the catalog's
// perf/budgets.ts, because those budgets count DOM work and this is search work.
describe('typing over 100,000 rows', () => {
	const ROWS = 100_000
	const rows = paletteRows(ROWS)
	const keys = ['a', 'al', 'ala', 'alas', 'alask', 'alaska']

	// Over the six keys, each row is checked this many times at most and matched word by word this
	// many times at most (6 and 6 when every key reads every row again).
	const SCREENED_PER_ROW = 2.7
	const SCORED_PER_ROW = 1.7

	it('reads each row once and checks fewer rows on every key', () => {
		const before = { ...searchWork }
		const screened: number[] = []
		for (const query of keys) {
			const from = searchWork.screened
			search(rows, query)
			screened.push(searchWork.screened - from)
		}
		expect(searchWork.prepared - before.prepared).toBe(ROWS)
		expect(screened[0]).toBe(ROWS)
		for (let i = 1; i < screened.length; i++) expect(screened[i], keys[i]).toBeLessThanOrEqual(screened[i - 1]!)
		expect(searchWork.screened - before.screened).toBeLessThanOrEqual(SCREENED_PER_ROW * ROWS)
		expect(searchWork.scored - before.scored).toBeLessThanOrEqual(SCORED_PER_ROW * ROWS)
	})

	it('reads no row again for a key that repeats the last search', () => {
		search(rows, 'alaska')
		const before = { ...searchWork }
		search(rows, 'alaska')
		expect(searchWork.prepared - before.prepared).toBe(0)
		expect(searchWork.screened - before.screened).toBeLessThan(ROWS / 10)
	})

	it('reads again only the row that changed', () => {
		const copy = paletteRows(1000)
		search(copy, 'ala')
		const before = { ...searchWork }
		copy[500] = { ...copy[500]!, label: 'Alaska trip' }
		const got = search(copy, 'alas')
		expect(searchWork.prepared - before.prepared).toBe(1)
		expect(got.some((f) => f.item === copy[500])).toBe(true)
	})

	it('keeps nothing for a list once it is forgotten', () => {
		const list = paletteRows(1000)
		search(list, 'ala')
		forgetSearch(list)
		const before = { ...searchWork }
		expect(search(list, 'alas')).toStrictEqual(referenceSearch(list, 'alas'))
		expect(searchWork.prepared - before.prepared).toBe(1000)
		expect(searchWork.screened - before.screened).toBe(1000)
	})
})
