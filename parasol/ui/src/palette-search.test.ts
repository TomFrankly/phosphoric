import { describe, expect, it } from 'vitest'
import { fuzzyMatch, initialsMatch, markRuns, mostUsedIds, noteRecent, noteUse, recentIds, search, useCounts } from './palette-search'

const rows = [
	{ label: 'Shuffle the cells', group: 'Cell', aliases: ['random', 'mix'] },
	{ label: 'Download', group: 'Export', aliases: ['save', 'export'] },
	{ label: 'Reshuffle the palette', group: 'Style' },
	{ label: 'Show history', group: 'History' },
	{ label: 'Polaroid', group: 'Apply a look' },
	{ label: 'Hide captions', group: 'View', also: 'Show captions' },
]
const labels = (query: string, byName?: (r: (typeof rows)[number]) => boolean) => search(rows, query, byName).map((f) => f.item.label)

describe('search', () => {
	it('returns everything, in order, for an empty search', () => {
		expect(labels('  ')).toEqual(rows.map((r) => r.label))
	})
	it('ranks a name that starts with the search, then a word that does, then anywhere, then the group', () => {
		expect(labels('shu')).toEqual(['Shuffle the cells', 'Reshuffle the palette'])
		expect(labels('sh')).toEqual(['Shuffle the cells', 'Show history', 'Hide captions'])
		expect(labels('his')).toEqual(['Show history'])
		expect(labels('look')).toEqual(['Polaroid'])
	})
	it('needs every word, in the name or the group', () => {
		expect(labels('style reshuffle')).toEqual(['Reshuffle the palette'])
		expect(labels('shuffle nothing')).toEqual([])
	})
	it('finds a row by another word for it, and says which', () => {
		expect(search(rows, 'rand')).toEqual([{ item: rows[0], via: 'random' }])
		expect(search(rows, 'save')).toEqual([{ item: rows[1], via: 'save' }])
	})
	it('says nothing about an alias when the name matched', () => {
		expect(search(rows, 'export')).toEqual([{ item: rows[1] }])
	})
	it('only matches an alias from the start of a word', () => {
		expect(labels('andom')).toEqual([])
	})
	it('finds a row by its name in another state, never shown', () => {
		expect(search(rows, 'show capt')).toEqual([{ item: rows[5], marks: [[5, 9]] }])
	})
	it('can find a row by its name alone', () => {
		expect(labels('look', (r) => r.group === 'Apply a look')).toEqual([])
	})
	it('treats the search as text, not a pattern', () => {
		expect(labels('(')).toEqual([])
		expect(search([{ label: 'x', aliases: ['c++'] }], 'c+')).toEqual([{ item: { label: 'x', aliases: ['c++'] }, via: 'c++' }])
	})
})

describe('match tiers (after the search audit)', () => {
	const cmds = [
		{ id: 'a', label: 'All workflows' },
		{ id: 'f', label: 'Folder' },
		{ id: 'r', label: 'Reader mode' },
		{ id: 'n', label: 'Send to Notion' },
		{ id: 'h', label: 'History' },
		{ id: 'w', label: 'New workflow' },
		{ id: 'p', label: 'Save page as PDF' },
		{ id: 'd', label: 'Dark mode' },
		{ id: 't', label: 'Set theme…', aliases: ['dark'] },
	]
	const found = (query: string, options?: Parameters<typeof search<(typeof cmds)[number]>>[2]) => search(cmds, query, options).map((f) => f.item.label)
	it('finds one letter only where a word starts: "f" finds Folder, not Workflows', () => {
		expect(found('f')).toEqual(['Folder'])
		expect(found('o')).toEqual([])
	})
	it('finds two letters inside a word only as initials: "to" doesn\'t find History', () => {
		expect(found('to')).toEqual(['Send to Notion'])
		expect(found('pd')).toEqual(['Save page as PDF'])
	})
	it('counts the initials as a word start: "rm" Reader mode, "nw" New workflow', () => {
		expect(found('rm')).toEqual(['Reader mode'])
		expect(found('nw')).toEqual(['New workflow'])
		expect(initialsMatch('take a screenshot', 'ts')).toEqual([0, 7])
		expect(initialsMatch('new workflow', 'wf')).toBeNull()
		expect(search(cmds, 'rm')[0].marks).toEqual([
			[0, 1],
			[7, 8],
		])
	})
	it('matches inside a word and by letters in order from three letters', () => {
		expect(found('ist')).toEqual(['History'])
		expect(found('wkf')).toEqual(['All workflows', 'New workflow'])
	})
	it('puts the name itself (or an alias that is the search) first', () => {
		expect(found('dark')).toEqual(['Set theme…', 'Dark mode'])
		expect(found('folder')).toEqual(['Folder'])
	})
	// The name that is the search, then an alias that is, then a name that starts with it.
	it('puts the name that is the search first, then an alias that is, then a name that starts with it', () => {
		const rows = [{ label: 'Schedule publish' }, { label: 'Republish all' }, { label: 'Go live', aliases: ['publish'] }, { label: 'Publish' }, { label: 'Publish now' }]
		expect(search(rows, 'publish').map((f) => f.item.label)).toEqual(['Publish', 'Go live', 'Publish now', 'Schedule publish', 'Republish all'])
		// The example from the task: Publish, Go live, then the rest in the order they had.
		expect(search(rows.filter((r) => r.label !== 'Publish now'), 'publish').map((f) => f.item.label)).toEqual(['Publish', 'Go live', 'Schedule publish', 'Republish all'])
		// Use breaks a tie, never a tier: the exact name stays first however often the alias row ran.
		expect(search(rows, 'publish', { uses: (r) => (r.label === 'Go live' ? 9 : 0) }).map((f) => f.item.label).slice(0, 2)).toEqual(['Publish', 'Go live'])
	})
	it('breaks ties by use, then keeps the given order', () => {
		expect(found('wo')).toEqual(['All workflows', 'New workflow'])
		expect(found('wo', { uses: (c) => (c.id === 'w' ? 3 : 0) })).toEqual(['New workflow', 'All workflows'])
	})
	it('puts a row marked after (a Settings page) last among rows that match as well', () => {
		const rows = [{ label: 'Reader settings', aliases: ['read'] }, { label: 'Reader mode' }, { label: 'Read aloud' }]
		const after = (r: { label: string }) => r.label.endsWith('settings')
		expect(search(rows, 'read', { after }).map((f) => f.item.label)).toEqual(['Reader mode', 'Read aloud', 'Reader settings'])
		// Its search words are never as good as its name: "read" is no exact match for it.
		expect(search(rows, 'read').map((f) => f.item.label)).toEqual(['Reader settings', 'Reader mode', 'Read aloud'])
	})
	it('still takes byName as a function', () => {
		expect(labels('look', (r) => r.group === 'Apply a look')).toEqual([])
	})
})

describe('recent ids', () => {
	const store = () => {
		const data = new Map<string, string>()
		return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string): void => void data.set(k, v) }
	}
	it('keeps the latest first, each once, up to a limit', () => {
		const s = store()
		noteRecent(s, 'k', 'a', 2)
		noteRecent(s, 'k', 'b', 2)
		expect(noteRecent(s, 'k', 'a', 2)).toEqual(['a', 'b'])
		expect(noteRecent(s, 'k', 'c', 2)).toEqual(['c', 'a'])
		expect(recentIds(s, 'k')).toEqual(['c', 'a'])
	})
	it('reads nothing from storage that is missing or broken', () => {
		expect(recentIds(undefined, 'k')).toEqual([])
		expect(recentIds({ getItem: () => '{' }, 'k')).toEqual([])
		expect(recentIds({ getItem: () => '{"a":1}' }, 'k')).toEqual([])
	})
	it('carries on when storage refuses to save', () => {
		const full = { getItem: (): string | null => null, setItem: (): void => {
			throw new Error('full')
		} }
		expect(noteRecent(full, 'k', 'a')).toEqual(['a'])
	})
})

describe('fuzzy search (flourish 108)', () => {
	const cmds = [{ label: 'Move to flow' }, { label: 'Hide captions' }, { label: 'Show history' }, { label: 'Make a view first' }]
	it('finds a name by its letters in order: "mvf" finds Move to flow', () => {
		expect(search([cmds[0]], 'mvf').map((f) => f.item.label)).toEqual(['Move to flow'])
	})
	it('puts letters that each start a word first', () => {
		expect(search(cmds, 'mvf').map((f) => f.item.label)).toEqual(['Make a view first', 'Move to flow'])
	})
	it('needs a letter in a new word to start that word', () => {
		expect(fuzzyMatch('hide captions', 'his')).toBeNull()
		expect(search(cmds, 'his').map((f) => f.item.label)).toEqual(['Show history'])
		expect(fuzzyMatch('move to flow', 'mvf')).toEqual([0, 2, 8])
	})
	it('ranks letter matches after every plain match', () => {
		const rows = [{ label: 'Move to flow' }, { label: 'mvf export' }]
		expect(search(rows, 'mvf').map((f) => f.item.label)).toEqual(['mvf export', 'Move to flow'])
	})
	it('says which letters of the name matched, for bold', () => {
		expect(search([cmds[0]], 'mvf')[0].marks).toEqual([
			[0, 1],
			[2, 3],
			[8, 9],
		])
		expect(search(cmds, 'his')[0].marks).toEqual([[5, 8]])
		expect(search(cmds, 'to mo')[0].marks).toEqual([
			[0, 2],
			[5, 7],
		])
	})
	it('marks nothing for a row found by its group or an alias', () => {
		expect(search([{ label: 'Download', group: 'Export' }], 'export')[0].marks).toBeUndefined()
	})
	it('cuts a label into bold and plain runs', () => {
		expect(markRuns('Move to flow', [[0, 1], [8, 9]])).toEqual([
			{ text: 'M', hit: true },
			{ text: 'ove to ', hit: false },
			{ text: 'f', hit: true },
			{ text: 'low', hit: false },
		])
		expect(markRuns('Plain', undefined)).toEqual([{ text: 'Plain', hit: false }])
	})
})

describe('use counts (Frequently used)', () => {
	const store = () => {
		const m = new Map<string, string>()
		return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string): void => void m.set(k, v) }
	}
	it('counts runs beside the recent ids and keeps the most used', () => {
		const s = store()
		noteUse(s, 'k', 'a')
		noteUse(s, 'k', 'b')
		noteUse(s, 'k', 'b')
		expect(useCounts(s, 'k')).toEqual({ a: 1, b: 2 })
		expect(s.getItem('k')).toBeNull()
		expect(noteUse(s, 'k', 'c', 2)).toEqual({ b: 2, c: 1 })
	})
	it('reads nothing from bad or missing storage', () => {
		expect(useCounts(undefined, 'k')).toEqual({})
		expect(useCounts({ getItem: () => '[1]' }, 'k')).toEqual({})
		expect(useCounts({ getItem: () => '{"a":"x","b":3}' }, 'k')).toEqual({ b: 3 })
		expect(useCounts({ getItem: () => '{' }, 'k')).toEqual({})
	})
	it('orders by count, a tie by the later run', () => {
		expect(mostUsedIds({ a: 1, b: 3, c: 1 }, ['c', 'a'])).toEqual(['b', 'c', 'a'])
	})
})
