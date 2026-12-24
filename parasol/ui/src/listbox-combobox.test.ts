// The combobox/listbox attributes and the paging reducer (listbox-combobox.ts).
import { describe, expect, it } from 'vitest'
import {
	comboboxProps,
	groupProps,
	listboxProps,
	listKeyMove,
	moveIndex,
	optionId,
	optionProps,
} from './listbox-combobox'

describe('attributes', () => {
	it('builds option ids from the list id', () => {
		expect(optionId('jump', 3)).toBe('jump-option-3')
	})

	it('wires the input to the list and the active option', () => {
		const props = comboboxProps({ listId: 'jump', activeIndex: 2, expanded: true, label: 'Jump' })
		expect(props).toMatchObject({
			role: 'combobox',
			'aria-controls': 'jump',
			'aria-expanded': 'true',
			'aria-autocomplete': 'list',
			'aria-activedescendant': 'jump-option-2',
			'aria-label': 'Jump',
		})
	})

	it('names no active option when closed or when nothing is active', () => {
		expect(comboboxProps({ listId: 'a', activeIndex: 1, expanded: false })['aria-activedescendant']).toBeUndefined()
		expect(comboboxProps({ listId: 'a', activeIndex: 1, expanded: false })['aria-expanded']).toBe('false')
		expect(comboboxProps({ listId: 'a', activeIndex: -1 })['aria-activedescendant']).toBeUndefined()
	})

	it('builds list, option and group attributes', () => {
		expect(listboxProps({ id: 'l', label: 'Results' })).toMatchObject({ id: 'l', role: 'listbox', 'aria-label': 'Results' })
		expect(optionProps('l', 1, { selected: true })).toMatchObject({ id: 'l-option-1', role: 'option', 'aria-selected': 'true' })
		expect(optionProps('l', 1, { selected: false, disabled: true })['aria-disabled']).toBe('true')
		expect(optionProps('l', 4, { selected: false, setsize: 20 })).toMatchObject({ 'aria-setsize': 20, 'aria-posinset': 5 })
		expect(optionProps('l', 4, { selected: false, setsize: 20, posinset: 12 })['aria-posinset']).toBe(12)
		expect(groupProps('h1')).toEqual({ role: 'group', 'aria-labelledby': 'h1' })
	})
})

describe('listKeyMove', () => {
	it('maps arrows and pages, and Home/End only on request', () => {
		expect(listKeyMove({ key: 'ArrowDown' })).toBe(1)
		expect(listKeyMove({ key: 'ArrowUp' })).toBe(-1)
		expect(listKeyMove({ key: 'PageDown' })).toBe('pageDown')
		expect(listKeyMove({ key: 'PageUp' })).toBe('pageUp')
		expect(listKeyMove({ key: 'Home' })).toBeNull()
		expect(listKeyMove({ key: 'Home' }, { homeEnd: true })).toBe('first')
		expect(listKeyMove({ key: 'End' }, { homeEnd: true })).toBe('last')
		expect(listKeyMove({ key: 'ArrowDown', metaKey: true })).toBeNull()
		expect(listKeyMove({ key: 'a' })).toBeNull()
	})
})

describe('moveIndex', () => {
	it('steps and wraps like the launcher list', () => {
		expect(moveIndex(0, 1, 5)).toBe(1)
		expect(moveIndex(4, 1, 5)).toBe(0)
		expect(moveIndex(0, -1, 5)).toBe(4)
		expect(moveIndex(4, 1, 5, { loop: false })).toBe(4)
		expect(moveIndex(0, -1, 5, { loop: false })).toBe(0)
	})

	it('starts from the right end when nothing is active', () => {
		expect(moveIndex(-1, 1, 5)).toBe(0)
		expect(moveIndex(-1, -1, 5)).toBe(4)
	})

	it('is -1 for an empty list or one with nothing choosable', () => {
		expect(moveIndex(0, 1, 0)).toBe(-1)
		expect(moveIndex(-1, 1, 3, { isSelectable: () => false })).toBe(-1)
		expect(moveIndex(1, 'last', 3, { isSelectable: () => false })).toBe(-1)
	})

	it('goes to the first and last choosable rows', () => {
		const headers = new Set([0, 5])
		const isSelectable = (i: number) => !headers.has(i)
		expect(moveIndex(3, 'first', 6, { isSelectable })).toBe(1)
		expect(moveIndex(3, 'last', 6, { isSelectable })).toBe(4)
	})

	it('pages without wrapping and lands on a choosable row', () => {
		expect(moveIndex(0, 'pageDown', 30, { pageSize: 10 })).toBe(10)
		expect(moveIndex(25, 'pageDown', 30, { pageSize: 10 })).toBe(29)
		expect(moveIndex(3, 'pageUp', 30, { pageSize: 10 })).toBe(0)
		expect(moveIndex(-1, 'pageDown', 30, { pageSize: 10 })).toBe(9)
		const isSelectable = (i: number) => i % 10 !== 0
		expect(moveIndex(1, 'pageDown', 30, { pageSize: 9, isSelectable })).toBe(11)
	})

	it('skips headers and disabled rows when stepping, wrapping over them', () => {
		const isSelectable = (i: number) => ![0, 3].includes(i)
		expect(moveIndex(2, 1, 5, { isSelectable })).toBe(4)
		expect(moveIndex(4, 1, 5, { isSelectable })).toBe(1)
		expect(moveIndex(1, -1, 5, { isSelectable })).toBe(4)
		expect(moveIndex(4, 1, 5, { isSelectable, loop: false })).toBe(4)
	})

	it('stays put when it is the only choosable row', () => {
		expect(moveIndex(2, 1, 4, { isSelectable: (i) => i === 2 })).toBe(2)
	})
})
