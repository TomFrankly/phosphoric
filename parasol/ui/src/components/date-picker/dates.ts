/**
 * The date picker's dates as plain text, so an app stores what it already has: a day is
 * `YYYY-MM-DD`, a day with a time `YYYY-MM-DDTHH:mm` (local time). Reading what someone types
 * ("Nov 12", "12/11/2026", "tomorrow", "9:30 pm") and showing a value back ("Nov 12, 2026",
 * "9:30 AM") live here too, so the picker and its tests share them.
 */

// chrono-node's English readers read natural phrases ("next friday"). Taking `en` by destructuring
// the import lets a bundler leave the other languages out (Vite can't resolve `chrono-node/en`).
// It's still large, so it loads when a date panel first opens (loadDateParser), not with the app.
type Chrono = typeof import('chrono-node').en
let chrono: Chrono | undefined
let chronoLoading: Promise<void> | undefined

/**
 * Loads the reader for typed dates (chrono-node) once. The date panel calls it as it opens, so the
 * reader is in before anything is typed; until then parseTypedDate reads only `YYYY-MM-DD` dates.
 */
export function loadDateParser(): Promise<void> {
	chronoLoading ??= import('chrono-node').then(
		({ en }) => {
			chrono = en
		},
		(err) => {
			chronoLoading = undefined
			throw err
		},
	)
	return chronoLoading
}

const pad = (n: number) => String(n).padStart(2, '0')
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/
const MOMENT = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/

/** A date's local day, `YYYY-MM-DD`. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Today, `YYYY-MM-DD` (local). */
export const todayKey = (now = new Date()) => dayKey(now)

/** Whether text is a real day, `YYYY-MM-DD`. */
export function isDay(s: unknown): s is string {
	if (typeof s !== 'string') return false
	const m = DAY.exec(s)
	if (!m) return false
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
	const t = new Date(y, mo - 1, d)
	return t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d
}

/** A value split into its day and its time (`HH:mm`, or null for a whole day). Null when it isn't a date. */
export function splitDate(v: string | null | undefined): { day: string; time: string | null } | null {
	if (!v) return null
	if (isDay(v)) return { day: v, time: null }
	const m = MOMENT.exec(v)
	if (!m) return null
	// A timestamp with a zone is shown in local time.
	if (/(Z|[+-]\d{2}:?\d{2})$/i.test(v)) {
		const d = new Date(v)
		if (Number.isNaN(d.getTime())) return null
		return { day: dayKey(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
	}
	return isDay(m[1]) ? { day: m[1], time: `${m[2]}:${m[3]}` } : null
}

/** A day and an optional time as a value. */
export const joinDate = (day: string, time: string | null) => (time ? `${day}T${time}` : day)

/** A day `n` days on (or back), `YYYY-MM-DD`. */
export function addDays(day: string, n: number): string {
	const [y, m, d] = day.split('-').map(Number)
	return dayKey(new Date(y, m - 1, d + n))
}

/** A day as a Date at local midnight. */
export function dayDate(day: string): Date {
	const [y, m, d] = day.split('-').map(Number)
	return new Date(y, m - 1, d)
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
	return Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86_400_000)
}
const ymd = (day: string): [number, number, number] => {
	const [y, m, d] = day.split('-').map(Number)
	return [y, m - 1, d]
}

// Short forms people type for the common days; chrono-node reads the rest.
const SHORT: Record<string, string> = { tod: 'today', tom: 'tomorrow', tmr: 'tomorrow', tmrw: 'tomorrow', tmw: 'tomorrow', yest: 'yesterday', yday: 'yesterday', now: 'today' }

/**
 * Text someone typed as a day and maybe a time, read by chrono-node's English parser (once
 * loadDateParser has loaded it; before that, only the exact forms):
 * `YYYY-MM-DD`, "today", "tom", "next friday", "in 3 weeks", "3 days ago", "Nov 12 3pm",
 * "11/12/2026". A date with no year is this year. The whole text must be one date (not a range,
 * no words left over). Null when it can't be read.
 */
export function parseTypedDate(text: string, now = new Date(), format?: DateFormat): { day: string; time: string | null } | null {
	const raw = text.trim()
	if (!raw) return null
	const exact = splitDate(raw)
	if (exact) return exact
	if (!chrono) {
		loadDateParser().catch(() => {})
		return null
	}
	const s = raw.toLowerCase().replace(/^([a-z]+)\b/, (w) => SHORT[w] ?? w)
	// A bare weekday ("fri", "friday 3pm") is the coming one; anything else reads as written, so
	// "Dec 3" is this year's and "last monday" stays behind.
	const ahead = /^(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/.test(s)
	// Day/Month/Year reads 3/4 as the 3rd of April.
	const reader = format === 'dmy' ? chrono.GB : chrono.casual
	const [r] = reader.parse(s, now, { forwardDate: ahead })
	if (!r || r.index !== 0 || r.text.length !== s.length || r.end) return null
	const d = r.start.date()
	return { day: dayKey(d), time: r.start.isCertain('hour') ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : null }
}

/**
 * A typed time as `HH:mm`: "9", "9:30", "930", "9pm", "9:30 PM", "21:30", "noon", "midnight".
 * Null when it isn't one.
 */
export function parseTime(text: string): string | null {
	const s = text.trim().toLowerCase().replace(/\./g, '')
	if (!s) return null
	if (s === 'noon') return '12:00'
	if (s === 'midnight') return '00:00'
	const m = /^(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a|p)?$/.exec(s)
	if (!m) return null
	let h = Number(m[1])
	const min = m[2] ? Number(m[2]) : 0
	const half = m[3]?.[0]
	if (min > 59) return null
	if (half) {
		if (h < 1 || h > 12) return null
		if (half === 'a' && h === 12) h = 0
		if (half === 'p' && h !== 12) h += 12
	} else if (h > 23) return null
	return `${pad(h)}:${pad(min)}`
}

/**
 * How a date is shown, as Notion names them: Short date "Nov 12, 2026", Full date
 * "November 12, 2026", Month/Day/Year "11/12/2026", Day/Month/Year "12/11/2026", Year/Month/Day
 * "2026/11/12", Relative "Tomorrow" (a week or more away, a short date). The value stored is
 * always `YYYY-MM-DD`.
 */
export type DateFormat = 'short' | 'full' | 'mdy' | 'dmy' | 'ymd' | 'relative'
/** How a time is shown: 12 hour "9:30 AM" or 24 hour "09:30". */
export type TimeFormat = '12' | '24'

/** The formats in menu order, with their names. */
export const DATE_FORMATS: { id: DateFormat; label: string }[] = [
	{ id: 'short', label: 'Short date' },
	{ id: 'full', label: 'Full date' },
	{ id: 'mdy', label: 'Month/Day/Year' },
	{ id: 'dmy', label: 'Day/Month/Year' },
	{ id: 'ymd', label: 'Year/Month/Day' },
	{ id: 'relative', label: 'Relative' },
]
export const TIME_FORMATS: { id: TimeFormat; label: string }[] = [
	{ id: '12', label: '12 hour' },
	{ id: '24', label: '24 hour' },
]

/** A day as people read it, "Nov 12, 2026" by default. */
export function formatDay(day: string, locale?: string, format: DateFormat = 'short', now = new Date()): string {
	const d = dayDate(day)
	const [y, m, dd] = [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())]
	switch (format) {
		case 'full':
			return new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', year: 'numeric' }).format(d)
		case 'mdy':
			return `${m}/${dd}/${y}`
		case 'dmy':
			return `${dd}/${m}/${y}`
		case 'ymd':
			return `${y}/${m}/${dd}`
		case 'relative': {
			const n = daysBetween(dayKey(now), day)
			if (Math.abs(n) <= 1) return ['Yesterday', 'Today', 'Tomorrow'][n + 1]
			if (n > 1 && n < 7) return new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(d)
			if (n < 0 && n > -7) return `Last ${new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(d)}`
			return formatDay(day, locale)
		}
		default:
			return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
	}
}

/** A time (`HH:mm`) as people read it: "9:30 AM", or "09:30" in 24 hour. */
export function formatTime(time: string, locale?: string, format?: TimeFormat): string {
	const [h, m] = time.split(':').map(Number)
	if (format === '24') return `${pad(h)}:${pad(m)}`
	return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: format === '12' ? true : undefined }).format(new Date(2000, 0, 1, h, m))
}

/** A value as people read it: "Nov 12, 2026" or "Nov 12, 2026 9:30 AM"; '' when it isn't a date. */
export function formatDate(v: string | null | undefined, locale?: string, format?: DateFormat, timeFormat?: TimeFormat): string {
	const p = splitDate(v)
	if (!p) return ''
	const day = formatDay(p.day, locale, format)
	return p.time ? `${day} ${formatTime(p.time, locale, timeFormat)}` : day
}

/** The first and last day of a preset range ("Last 7 days") ending today, `[from, to]`. */
export type RangePreset = { id: string; label: string; range: (today: string) => [string, string] | null }
const monthStart = (day: string, back = 0) => {
	const d = dayDate(day)
	return dayKey(new Date(d.getFullYear(), d.getMonth() - back, 1))
}
/** Ranges offered beside the two months, as Google Analytics and Stripe name them. */
export const RANGE_PRESETS: RangePreset[] = [
	{ id: 'today', label: 'Today', range: (t) => [t, t] },
	{ id: '7d', label: 'Last 7 days', range: (t) => [addDays(t, -6), t] },
	{ id: '4w', label: 'Last 4 weeks', range: (t) => [addDays(t, -27), t] },
	{ id: '1m', label: 'Last month', range: (t) => [monthStart(t, 1), addDays(monthStart(t), -1)] },
	{ id: '3m', label: 'Last 3 months', range: (t) => [monthStart(t, 3), addDays(monthStart(t), -1)] },
	{ id: 'mtd', label: 'Month to date', range: (t) => [monthStart(t), t] },
	{ id: 'qtd', label: 'Quarter to date', range: (t) => [monthStart(t, dayDate(t).getMonth() % 3), t] },
	{ id: 'ytd', label: 'Year to date', range: (t) => [`${t.slice(0, 4)}-01-01`, t] },
]
/** Days offered beside the two months when the picker sets one date. */
export const DAY_PRESETS: RangePreset[] = [
	{ id: 'today', label: 'Today', range: (t) => [t, t] },
	{ id: 'tomorrow', label: 'Tomorrow', range: (t) => [addDays(t, 1), addDays(t, 1)] },
	{ id: 'week', label: 'In a week', range: (t) => [addDays(t, 7), addDays(t, 7)] },
	{ id: '2w', label: 'In 2 weeks', range: (t) => [addDays(t, 14), addDays(t, 14)] },
	{ id: 'month', label: 'In a month', range: (t) => { const d = dayDate(t); const k = dayKey(new Date(d.getFullYear(), d.getMonth() + 1, d.getDate())); return [k, k] } },
	{ id: 'nextmon', label: 'Next Monday', range: (t) => { const k = addDays(t, ((8 - dayDate(t).getDay()) % 7) || 7); return [k, k] } },
]

/** Whether a day is within `min` and `max` (either left out means no limit that way). */
export const inBounds = (day: string, min?: string | null, max?: string | null) => (!min || day >= min) && (!max || day <= max)
