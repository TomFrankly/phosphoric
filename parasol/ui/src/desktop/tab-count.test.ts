// A tab's count: the number in the tab's name, null while it isn't known, anything else none.
import { describe, expect, it } from 'vitest'
import { tabCount, tabCountName, tabCountText } from './tab-count'

describe('tabCount', () => {
	it('keeps a number and null (not known yet); anything else is none', () => {
		expect([3, 0, null, undefined, NaN, Infinity].map(tabCount)).toEqual([3, 0, null, undefined, undefined, undefined])
	})
	it('puts a known count in the name, in the order it shows', () => {
		expect(tabCountName('Open', 2)).toBe('Open, 2')
		expect(tabCountName('Open', 0)).toBe('Open, 0')
		expect(tabCountName('Open', null)).toBe('Open')
		expect(tabCountName('Open', undefined)).toBe('Open')
	})
	it('groups a count’s figures with the locale’s separators, shown and read the same', () => {
		expect(tabCountText(1065)).toBe((1065).toLocaleString())
		expect(tabCountText(42)).toBe('42')
		expect(tabCountName('All', 1065)).toBe(`All, ${(1065).toLocaleString()}`)
	})
})
