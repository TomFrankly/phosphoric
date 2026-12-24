import { beforeEach, describe, expect, it } from 'vitest'
import { configureFlags, defineFlag, flag, flagList, flagOverrides, flagParam, flagSource, flagsLink, parseFlagParam, resetFlags, setFlag } from './flags.svelte'

describe('flags', () => {
	beforeEach(() => {
		localStorage.clear()
		configureFlags({ storageKey: 'test:flags', search: '', dev: true })
		resetFlags()
	})

	defineFlag({ id: 'alpha', title: 'Alpha', description: 'A', default: false })
	defineFlag({ id: 'beta', title: 'Beta', description: 'B', default: true })
	defineFlag({ id: 'shipped', title: 'Shipped', description: 'S', default: false, ship: true })

	it('reads defaults, and false for an unknown id', () => {
		expect(flag('alpha')).toBe(false)
		expect(flag('beta')).toBe(true)
		expect(flag('nope')).toBe(false)
		expect(flagSource('alpha')).toBe('default')
		expect(flagList().map((f) => f.id)).toEqual(expect.arrayContaining(['alpha', 'beta', 'shipped']))
	})

	it('keeps the first definition of an id', () => {
		defineFlag({ id: 'alpha', title: 'Other', description: '', default: true })
		expect(flag('alpha')).toBe(false)
		expect(() => defineFlag({ id: 'Bad Id', title: '', description: '', default: false })).toThrow()
	})

	it('takes this browser’s setting, remembered', () => {
		setFlag('alpha', true)
		expect(flag('alpha')).toBe(true)
		expect(flagSource('alpha')).toBe('browser')
		expect(JSON.parse(localStorage.getItem('test:flags')!)).toEqual({ alpha: true })
		configureFlags({ storageKey: 'test:flags' })
		expect(flag('alpha')).toBe(true)
		setFlag('alpha', null)
		expect(flag('alpha')).toBe(false)
		expect(localStorage.getItem('test:flags')).toBeNull()
	})

	it('puts the address over the browser, and a toggle drops the address’s', () => {
		setFlag('alpha', false)
		configureFlags({ search: '?flags=alpha,-beta,Bad Id' })
		expect(flag('alpha')).toBe(true)
		expect(flag('beta')).toBe(false)
		expect(flagSource('beta')).toBe('address')
		setFlag('beta', true)
		expect(flagSource('beta')).toBe('browser')
		expect(flag('beta')).toBe(true)
	})

	it('is its default in a production build unless shipped', () => {
		configureFlags({ search: '?flags=alpha,shipped', dev: false })
		expect(flag('alpha')).toBe(false)
		expect(flagSource('alpha')).toBe('default')
		expect(flag('shipped')).toBe(true)
		configureFlags({ dev: true })
	})

	it('makes a link with the overrides', () => {
		setFlag('alpha', true)
		setFlag('beta', false)
		expect(flagOverrides()).toEqual({ alpha: true, beta: false })
		expect(flagsLink('http://x.test/?w=a&flags=old')).toBe('http://x.test/?w=a&flags=alpha%2C-beta')
		resetFlags()
		expect(flagsLink('http://x.test/?flags=old')).toBe('http://x.test/')
	})

	it('parses and writes the address form', () => {
		expect(parseFlagParam(' a, -b ,+c,!d,,')).toEqual({ a: true, b: false, c: true, d: false })
		expect(flagParam({ a: true, b: false })).toBe('a,-b')
	})
})
