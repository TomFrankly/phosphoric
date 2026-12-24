/**
 * Fractional indexes: the `order` key that sorts a node among its siblings. Keys are strings of
 * base-62 digits read as a fraction (0.xyz…), compared as plain strings, so placing a node between
 * two others makes one new key and touches nothing else.
 *
 *   keyBetween(null, null)    → 'V'        the first key
 *   keyBetween('V', null)     → 'W'        after the last (steps by one, so appends stay short)
 *   keyBetween('V', 'W')      → 'VV'       between two
 *   keysBetween(null, null, 3) → three keys spread evenly (a whole list at once)
 *
 * A key is never empty and never ends in '0', so there is always room before it.
 */
export const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const BASE = DIGITS.length
const digit = (c: string | undefined) => (c === undefined ? 0 : DIGITS.indexOf(c))

/** True for a usable key: base-62 digits only, not empty, no trailing '0'. */
export function isKey(key: unknown): key is string {
	if (typeof key !== 'string' || !key.length || key.endsWith('0')) return false
	for (let i = 0; i < key.length; i++) {
		const c = key.charCodeAt(i)
		// 0-9, A-Z, a-z
		if (!((c > 47 && c < 58) || (c > 64 && c < 91) || (c > 96 && c < 123))) return false
	}
	return true
}

/** The fraction strictly between `a` and `b` ('' is 0, null is 1). */
function between(a: string, b: string | null, step: boolean): string {
	if (b !== null) {
		let n = 0
		while (n < b.length && (a[n] ?? '0') === b[n]) n++
		if (n > 0) return b.slice(0, n) + between(a.slice(n), b.slice(n), step)
	}
	const da = digit(a[0])
	const db = b === null ? BASE : digit(b[0])
	if (db - da > 1) {
		// Room for a digit: one past `a` when appending (short keys for long lists), else the middle.
		return DIGITS[step ? da + 1 : Math.round((da + db) / 2)]
	}
	if (b !== null && b.length > 1) return b[0]
	return DIGITS[da] + between(a.slice(1), null, step)
}

/** A key that sorts after `a` and before `b` (null: no bound). Throws when `a` isn't before `b`. */
export function keyBetween(a: string | null, b: string | null): string {
	if (a !== null && !isKey(a)) throw new Error(`Not an order key: ${a}`)
	if (b !== null && !isKey(b)) throw new Error(`Not an order key: ${b}`)
	if (a !== null && b !== null && a >= b) throw new Error(`${a} isn't before ${b}`)
	if (a === null && b !== null) return before(b)
	return between(a ?? '', b, a !== null && b === null)
}

/** A key before `b`: one digit less when there's room, so prepends stay short too. */
function before(b: string): string {
	const d = digit(b[0])
	if (d > 1) return DIGITS[d - 1]
	if (d === 1) return b.length > 1 ? '1' : '0z'
	return '0' + before(b.slice(1))
}

/** `n` keys in order between `a` and `b`, spread evenly so none grows long. */
export function keysBetween(a: string | null, b: string | null, n: number): string[] {
	if (n <= 0) return []
	if (n === 1) return [keyBetween(a, b)]
	if (a !== null && b === null) {
		// After the last: step along, as one-by-one appends would.
		const out: string[] = []
		for (let i = 0, at = a; i < n; i++) out.push((at = keyBetween(at, null)))
		return out
	}
	keyBetween(a, b) // checks the bounds
	return spread(a, b, n)
}

/** Bisects the gap, so a list of n keys needs only about log62(n) + 1 digits. */
function spread(a: string | null, b: string | null, n: number): string[] {
	if (n <= 0) return []
	const key = between(a ?? '', b, false)
	const mid = Math.floor(n / 2)
	return [...spread(a, key, mid), key, ...spread(key, b, n - mid - 1)]
}

/** The positions of the longest run of keys that already ascend (nulls never do): the nodes `arrange` can leave alone. */
export function longestRun(keys: (string | null)[]): number[] {
	const tails: number[] = []
	const prev = new Array<number>(keys.length).fill(-1)
	keys.forEach((k, i) => {
		if (k === null) return
		let lo = 0
		let hi = tails.length
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (keys[tails[mid]]! < k) lo = mid + 1
			else hi = mid
		}
		if (lo > 0) prev[i] = tails[lo - 1]
		tails[lo] = i
	})
	const out: number[] = []
	for (let i = tails.at(-1) ?? -1; i >= 0; i = prev[i]) out.push(i)
	return out.reverse()
}

const WIDTH = 11 // 62^11 > 2^64: every double fits
const SIGN = 1n << 63n
/**
 * An order key for a position kept as a number elsewhere (a database's `pos`, a page's place on a
 * server): keys sort as the numbers do, so siblings ordered by number and by key agree. Every key
 * is 12 digits (11 for the number's bits, then 'V' so none ends in '0'). NaN sorts last.
 *
 *   numberKey(1) < numberKey(1.5) < numberKey(2)      numberKey(-3) < numberKey(0)
 */
export function numberKey(n: number): string {
	const v = new DataView(new ArrayBuffer(8))
	v.setFloat64(0, Number.isNaN(n) ? Infinity : n === 0 ? 0 : n)
	let u = v.getBigUint64(0)
	// Positive numbers: set the sign bit; negative: flip every bit (so more negative sorts first).
	u = u & SIGN ? ~u & (SIGN * 2n - 1n) : u | SIGN
	let out = ''
	for (let i = 0; i < WIDTH; i++) {
		out = DIGITS[Number(u % 62n)] + out
		u /= 62n
	}
	return out + 'V'
}
