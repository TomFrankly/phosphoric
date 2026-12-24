/**
 * Seconds as text and back, for TimeField (and anything else that shows a time or a duration):
 *
 * - `formatSeconds(62.5)` → "01:02.5"; `{ format: 'duration' }` → "1m 2.5s".
 * - `parseSeconds(text)` reads what someone typed: "15.8", "1:02", "1:02.5", "01:02:03.25",
 *   "00:01:02,500" (SRT), "90s", "1m30s", "2m", "1h 5m", "1h30" → seconds, or null.
 * - `spokenSeconds(62.5)` → "1 minute 2.5 seconds", for screen readers (aria-valuetext).
 */

/** How a time shows: `clock` "01:02.5" / "1:02:03.5", or `duration` "1h 2m 3.5s". */
export type SecondsFormat = 'clock' | 'duration'

export type SecondsFormatOptions = {
	format?: SecondsFormat
	/** Digits after the seconds' point, 0 to 3 (default 1). */
	decimals?: number
	/** Clock only: always show hours ("0:01:02.5"), not only from an hour up. */
	hours?: boolean
}

const digits = (d: number | undefined) => Math.min(3, Math.max(0, Math.round(d ?? 1)))

/** Whole hours, minutes and seconds (seconds keep `decimals`), after rounding to what shows. */
function split(seconds: number, decimals: number) {
	const per = 10 ** decimals
	const units = Math.round(Math.abs(seconds) * per)
	const h = Math.floor(units / (3600 * per))
	const m = Math.floor(units / (60 * per)) % 60
	const s = (units % (60 * per)) / per
	return { negative: seconds < 0 && units > 0, h, m, s }
}

/** Seconds as text: see `SecondsFormatOptions`. Not a number shows as "–". */
export function formatSeconds(seconds: number, opts: SecondsFormatOptions = {}): string {
	if (!Number.isFinite(seconds)) return '–'
	const decimals = digits(opts.decimals)
	const { negative, h, m, s } = split(seconds, decimals)
	const sign = negative ? '-' : ''
	if (opts.format === 'duration') {
		const sec = trim(s.toFixed(decimals))
		const parts = [h && `${h}h`, m && `${m}m`, (s || (!h && !m)) && `${sec}s`].filter(Boolean)
		return sign + parts.join(' ')
	}
	const ss = s.toFixed(decimals).padStart(decimals ? decimals + 3 : 2, '0')
	if (h || opts.hours) return `${sign}${h}:${String(m).padStart(2, '0')}:${ss}`
	return `${sign}${String(m).padStart(2, '0')}:${ss}`
}

const trim = (n: string) => (n.includes('.') ? n.replace(/\.?0+$/, '') : n)

const UNIT: Record<string, number> = { h: 3600, m: 60, s: 1, ms: 0.001 }
const unitOf = (word: string) =>
	/^(h|hr|hrs|hour|hours)$/.test(word)
		? 'h'
		: /^(m|min|mins|minute|minutes)$/.test(word)
			? 'm'
			: /^(s|sec|secs|second|seconds)$/.test(word)
				? 's'
				: /^(ms|msec|millisecond|milliseconds)$/.test(word)
					? 'ms'
					: null

const NUM = String.raw`(?:\d+(?:\.\d*)?|\.\d+)`

/**
 * Seconds from typed text, or null when it can't be read. Takes plain seconds ("15.8"), a clock
 * ("1:02", "1:02.5", "01:02:03.25"; a comma works as the point, as in SRT) and units ("90s",
 * "1m30s", "2m", "1h 5m", "1 min 30 sec"; a bare number after h or m is the next unit down, so
 * "1h30" is an hour and a half and "2m15" is 135 seconds). A leading "-" makes it negative.
 */
export function parseSeconds(text: string): number | null {
	let t = text.trim().toLowerCase().replace(/,/g, '.')
	if (!t) return null
	let sign = 1
	if (/^[-−]/.test(t)) {
		sign = -1
		t = t.slice(1).trim()
	}
	const done = (n: number) => (Number.isFinite(n) ? sign * n || 0 : null)

	if (new RegExp(`^${NUM}$`).test(t)) return done(Number(t))

	if (new RegExp(`^(?:\\d+:){1,2}${NUM}$`).test(t)) {
		const parts = t.split(':').map(Number)
		return done(parts.reduce((total, n) => total * 60 + n, 0))
	}

	// Units: number, unit, number, unit… with an optional bare number at the end.
	const re = new RegExp(`(${NUM})\\s*([a-z]*)\\s*`, 'y')
	let total = 0
	let last: string | null = null
	let at = 0
	const seen = new Set<string>()
	while (at < t.length) {
		re.lastIndex = at
		const m = re.exec(t)
		if (!m) return null
		at = re.lastIndex
		const n = Number(m[1])
		let unit = m[2] ? unitOf(m[2]) : null
		if (m[2] && !unit) return null
		if (!unit) {
			// A bare number: only last, and only after hours or minutes.
			if (at < t.length || !last || last === 's' || last === 'ms') return null
			unit = last === 'h' ? 'm' : 's'
		}
		if (seen.has(unit)) return null
		seen.add(unit)
		total += n * UNIT[unit]
		last = unit
	}
	return last ? done(total) : null
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Seconds as words for a screen reader: "1 hour 2 minutes 3.5 seconds", "0 seconds". */
export function spokenSeconds(seconds: number, decimals = 1): string {
	if (!Number.isFinite(seconds)) return 'no time'
	const { negative, h, m, s } = split(seconds, digits(decimals))
	const sec = Number(s.toFixed(digits(decimals)))
	const parts = [h && plural(h, 'hour'), m && plural(m, 'minute'), (sec || (!h && !m)) && plural(sec, 'second')].filter(Boolean)
	return (negative ? 'minus ' : '') + parts.join(' ')
}
