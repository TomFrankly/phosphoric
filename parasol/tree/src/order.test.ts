import { describe, expect, it } from 'vitest'
import { isKey, keyBetween, keysBetween, numberKey } from './order'

/** A seeded random number generator, so a failing run can be repeated. */
function rng(seed: number) {
	return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
}

describe('order keys', () => {
	it('makes a first key, and keys after and before it', () => {
		expect(keyBetween(null, null)).toBe('V')
		expect(keyBetween('V', null)).toBe('W')
		expect(keyBetween(null, 'V')).toBe('U')
		const mid = keyBetween('V', 'W')
		expect(mid > 'V' && mid < 'W').toBe(true)
	})

	it('refuses bad bounds', () => {
		expect(() => keyBetween('W', 'V')).toThrow()
		expect(() => keyBetween('V', 'V')).toThrow()
		expect(() => keyBetween('V0', null)).toThrow()
		expect(() => keyBetween('', null)).toThrow()
		expect(() => keyBetween('a-b', null)).toThrow()
	})

	it('keeps appends and prepends short', () => {
		let last: string | null = null
		for (let i = 0; i < 1000; i++) last = keyBetween(last, null)
		expect(last!.length).toBeLessThanOrEqual(35)
		let first: string | null = null
		const seen: string[] = []
		for (let i = 0; i < 200; i++) seen.push((first = keyBetween(null, first)))
		expect([...seen].reverse()).toEqual([...seen].sort().reduce<string[]>((a, k) => [...a, k], []))
		expect(first!.length).toBeLessThanOrEqual(10)
	})

	it('always fits a key between two neighbors, even squeezed into one gap', () => {
		let a = 'V'
		const b = 'W'
		for (let i = 0; i < 200; i++) {
			const k = keyBetween(a, b)
			expect(isKey(k)).toBe(true)
			expect(k > a && k < b).toBe(true)
			a = k
		}
		let hi = 'W'
		for (let i = 0; i < 200; i++) {
			const k = keyBetween('V', hi)
			expect(isKey(k) && k > 'V' && k < hi).toBe(true)
			hi = k
		}
	})

	it('keeps any sequence of random inserts in order, with unique keys', () => {
		const rand = rng(7)
		const list: string[] = []
		for (let i = 0; i < 2000; i++) {
			const at = Math.floor(rand() * (list.length + 1))
			const k = keyBetween(list[at - 1] ?? null, list[at] ?? null)
			expect(isKey(k)).toBe(true)
			list.splice(at, 0, k)
		}
		expect([...list].sort()).toEqual(list)
		expect(new Set(list).size).toBe(list.length)
		expect(Math.max(...list.map((k) => k.length))).toBeLessThan(20)
	})

	it('spreads a whole list evenly, so 1000 keys need three digits', () => {
		for (const [a, b] of [[null, null], ['V', null], [null, 'V'], ['V', 'W']] as const) {
			const keys = keysBetween(a, b, 1000)
			expect(keys).toHaveLength(1000)
			expect([...keys].sort()).toEqual(keys)
			expect(new Set(keys).size).toBe(1000)
			for (const k of keys) expect(isKey(k) && (a === null || k > a) && (b === null || k < b)).toBe(true)
		}
		expect(Math.max(...keysBetween(null, null, 1000).map((k) => k.length))).toBeLessThanOrEqual(3)
		expect(keysBetween(null, null, 0)).toEqual([])
		expect(keysBetween('V', 'W', 1)).toEqual([keyBetween('V', 'W')])
	})
})

describe('numberKey', () => {
	it('sorts as the numbers do, and every key is a usable key', () => {
		const nums = [-1e300, -1000, -1.5, -1, -0.25, 0, 1e-300, 0.25, 1, 1.5, 2, 3, 1000, 1e300, Infinity]
		const keys = nums.map(numberKey)
		for (const k of keys) expect(isKey(k)).toBe(true)
		expect([...keys].sort()).toEqual(keys)
		expect(new Set(keys).size).toBe(keys.length)
		expect(numberKey(-0)).toBe(numberKey(0))
		const r = rng(7)
		for (let i = 0; i < 500; i++) {
			const a = (r() - 0.5) * 1e6
			const b = (r() - 0.5) * 1e6
			expect(numberKey(a) < numberKey(b)).toBe(a < b)
		}
		// Room between two of them, for a key made by keyBetween.
		expect(keyBetween(numberKey(1), numberKey(2)) > numberKey(1)).toBe(true)
	})
})
