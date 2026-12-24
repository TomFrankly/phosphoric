import { describe, expect, it } from 'vitest'
import { hexToHsv, hsvToHex, parseHex } from './color'

describe('parseHex', () => {
	it('reads three and six digits, with or without #, in any case', () => {
		expect(parseHex('#abc')).toBe('#aabbcc')
		expect(parseHex('ABC')).toBe('#aabbcc')
		expect(parseHex(' #33AAFF ')).toBe('#33aaff')
		expect(parseHex('33aaff')).toBe('#33aaff')
	})
	it('is null for anything else', () => {
		for (const t of ['', '#', 'abcd', '#12345', '#1234567', 'red', 'ggg']) expect(parseHex(t)).toBeNull()
	})
})

describe('hexToHsv', () => {
	it('reads the primaries and grays', () => {
		expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 })
		expect(hexToHsv('#00ff00')).toEqual({ h: 120, s: 1, v: 1 })
		expect(hexToHsv('#0000ff')).toEqual({ h: 240, s: 1, v: 1 })
		expect(hexToHsv('#ffffff')).toEqual({ h: 0, s: 0, v: 1 })
		expect(hexToHsv('#000000')).toEqual({ h: 0, s: 0, v: 0 })
	})
	it('reads text that is not a color as black', () => {
		expect(hexToHsv('nope')).toEqual({ h: 0, s: 0, v: 0 })
	})
	it('keeps hue in 0–360 for magentas', () => {
		const { h } = hexToHsv('#ff0080')
		expect(h).toBeGreaterThan(300)
		expect(h).toBeLessThan(360)
	})
})

describe('hsvToHex', () => {
	it('writes the primaries', () => {
		expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe('#ff0000')
		expect(hsvToHex({ h: 60, s: 1, v: 1 })).toBe('#ffff00')
		expect(hsvToHex({ h: 180, s: 1, v: 1 })).toBe('#00ffff')
		expect(hsvToHex({ h: 300, s: 1, v: 1 })).toBe('#ff00ff')
		expect(hsvToHex({ h: 200, s: 0, v: 0.5 })).toBe('#808080')
	})
	it('goes back to the same hex for every color it reads', () => {
		for (const hex of ['#33aaff', '#123456', '#fedcba', '#7f7f7f', '#e11d48', '#010203']) expect(hsvToHex(hexToHsv(hex))).toBe(hex)
	})
})
