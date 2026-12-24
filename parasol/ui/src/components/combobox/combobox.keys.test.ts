import { describe, expect, it } from 'vitest'
import { nextComboboxIndex, typeaheadIndex } from './combobox.keys'

const all = () => true

describe('nextComboboxIndex', () => {
	it('moves down and up, wrapping', () => {
		expect(nextComboboxIndex(3, -1, 1, all)).toBe(0)
		expect(nextComboboxIndex(3, 2, 1, all)).toBe(0)
		expect(nextComboboxIndex(3, 0, -1, all)).toBe(2)
		expect(nextComboboxIndex(3, 3, -1, all)).toBe(2)
	})
	it('skips rows that are not selectable', () => {
		const odd = (i: number) => i % 2 === 1
		expect(nextComboboxIndex(5, -1, 1, odd)).toBe(1)
		expect(nextComboboxIndex(5, 1, 1, odd)).toBe(3)
		expect(nextComboboxIndex(5, 3, 1, odd)).toBe(1)
	})
	it('is -1 when nothing can be chosen', () => {
		expect(nextComboboxIndex(0, -1, 1, all)).toBe(-1)
		expect(nextComboboxIndex(3, -1, 1, () => false)).toBe(-1)
	})
})

describe('typeaheadIndex', () => {
	const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July']
	it('finds the first row starting with the letters', () => {
		expect(typeaheadIndex(months, 'ma', -1, all)).toBe(2)
		expect(typeaheadIndex(months, 'jul', -1, all)).toBe(6)
	})
	it('cycles through rows with a repeated letter', () => {
		expect(typeaheadIndex(months, 'j', 0, all)).toBe(5)
		expect(typeaheadIndex(months, 'jj', 5, all)).toBe(6)
	})
	it('keeps the current row while it still matches a longer search', () => {
		expect(typeaheadIndex(months, 'mar', 2, all)).toBe(2)
	})
	it('skips rows that cannot be chosen and returns -1 without a match', () => {
		expect(typeaheadIndex(months, 'm', -1, (i) => i !== 2)).toBe(4)
		expect(typeaheadIndex(months, 'z', -1, all)).toBe(-1)
	})
})
