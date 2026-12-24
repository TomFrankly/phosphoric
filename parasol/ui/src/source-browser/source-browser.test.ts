// The source browser's base: fuzzy finding, pages of groups, and the app's list of sources.
import { describe, expect, it } from 'vitest'
import { fuzzyCost, searchNames } from './find'
import { addPage, localPages, pageOfGroups, sourceList } from './model'

describe('searchNames, fuzzy', () => {
	const items = ['house', 'house-plus', 'mouse', 'rocket', 'trash', 'arrow-up'].map((name) => ({ name }))
	const names = (q: string) => searchNames(items, q).map((i) => i.name)

	it('finds letters left out, after the closer matches', () => {
		expect(names('hse')).toEqual(['house', 'house-plus'])
		expect(names('rckt')).toEqual(['rocket'])
	})
	it('finds one letter wrong, missing, extra or swapped', () => {
		expect(names('hosue')).toContain('house')
		expect(names('rockt')).toEqual(['rocket'])
		expect(names('trassh')).toEqual(['trash'])
	})
	it('keeps exact and prefix matches first', () => {
		expect(names('house')[0]).toBe('house')
		expect(names('ouse')).toEqual(['house', 'house-plus', 'mouse'])
	})
	it('doesn’t match loosely on one letter', () => {
		expect(fuzzyCost('h', 'house')).toBe(-1)
		expect(names('zq')).toEqual([])
	})
})

describe('pages', () => {
	const groups = [
		{ id: 'a', label: 'A', items: [1, 2, 3] },
		{ id: 'b', label: 'B', items: [4, 5, 6, 7] },
	]
	it('cuts groups where a page ends and joins them back up', () => {
		const p0 = pageOfGroups(groups, 0, 4)
		const p1 = pageOfGroups(groups, 1, 4)
		expect(p0).toEqual({ groups: [groups[0], { id: 'b', label: 'B', items: [4] }], more: true, total: 7 })
		expect(p1.more).toBe(false)
		expect(addPage(p0.groups, p1.groups)).toEqual(groups)
	})
	it('ranks a local list once per query', () => {
		let runs = 0
		const search = localPages((q) => (runs++, [{ id: 'x', items: q ? [q] : ['all'] }]), 1)
		search('a', 0)
		search('a', 1)
		expect(runs).toBe(1)
		search('b', 1)
		expect(runs).toBe(2)
	})
	it('a list the app sets, else the fallback', () => {
		const list = sourceList(() => ['fallback'])
		expect(list.list()).toEqual(['fallback'])
		let heard = 0
		list.watch(() => heard++)
		list.set(['mine'])
		expect(list.list()).toEqual(['mine'])
		expect(heard).toBe(1)
	})
})
