// RelativeTime (flourish 62): relative words that stay current, cross-fade when they change,
// and give the exact time in a tooltip.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import RelativeTime from './relative-time.svelte'
import ChatMessage from '../../chat/ChatMessage.svelte'
import { exactTime, KEPT_LOCALES, RELATIVE_TICK_MS, relativeMoment, relativeText, type RelativeInput } from './relative-time'

afterEach(() => {
	cleanup()
	vi.useRealTimers()
})

const NOW = new Date(2026, 10, 24, 16, 12).getTime() // Tue 24 Nov 2026, 4:12 PM
const MIN = 60_000
const ago = (ms: number) => NOW - ms

describe('relativeText', () => {
	it('words a moment by how long ago it was', () => {
		expect(relativeText(ago(10_000), NOW, 'en-US')).toBe('Just now')
		expect(relativeText(ago(MIN), NOW, 'en-US')).toBe('1 minute ago')
		expect(relativeText(ago(5 * MIN), NOW, 'en-US')).toBe('5 minutes ago')
		expect(relativeText(ago(3 * 60 * MIN), NOW, 'en-US')).toBe('3 hours ago')
		expect(relativeText(NOW + 5 * MIN, NOW, 'en-US')).toBe('In 5 minutes')
	})

	it('names yesterday and the last week by day, with the time; older ones by date', () => {
		expect(relativeText(new Date(2026, 10, 23, 16, 12), NOW, 'en-US')).toBe('Yesterday 4:12 PM')
		expect(relativeText(new Date(2026, 10, 20, 9, 0), NOW, 'en-US')).toBe('Friday 9:00 AM')
		expect(relativeText(new Date(2026, 10, 2, 9, 0), NOW, 'en-US')).toBe('Nov 2')
		expect(relativeText(new Date(2025, 10, 2, 9, 0), NOW, 'en-US')).toBe('Nov 2, 2025')
	})

	it('words a whole day without a time, and nothing for a value that isn’t a date', () => {
		expect(relativeText('2026-11-24', NOW, 'en-US')).toBe('Today')
		expect(relativeText('2026-11-23', NOW, 'en-US')).toBe('Yesterday')
		expect(relativeText('2026-11-27', NOW, 'en-US')).toBe('In 3 days')
		expect(relativeText('2026-10-01', NOW, 'en-US')).toBe('Oct 1')
		expect(relativeText('not a date', NOW)).toBe('')
	})

	it('gives the exact time in full', () => {
		expect(exactTime(NOW, 'en-US')).toBe('Tuesday, November 24, 2026 at 4:12 PM')
		expect(exactTime('2026-11-24', 'en-US')).toBe('Tuesday, November 24, 2026')
	})
})

/** Reference: the same wording with new formatters made on every call, in the current time zone. */
const reference = {
	relativeText(value: RelativeInput, now: number, locale?: string): string {
		const m = relativeMoment(value)
		if (!m) return ''
		const capital = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1)
		const midnight = (ms: number) => {
			const d = new Date(ms)
			return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
		}
		const HOUR = 60 * MIN
		const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
		const days = Math.round((midnight(m.at) - midnight(now)) / (24 * HOUR))
		const date = (withYear: boolean) =>
			new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: withYear ? 'numeric' : undefined }).format(m.at)
		const otherYear = new Date(m.at).getFullYear() !== new Date(now).getFullYear()
		if (m.day) {
			if (Math.abs(days) <= 6) return capital(rtf.format(days, 'day'))
			return date(otherYear)
		}
		const diff = m.at - now
		const abs = Math.abs(diff)
		if (abs < 45_000) return 'Just now'
		if (abs < 45 * MIN) return capital(rtf.format(Math.round(diff / MIN) || Math.sign(diff), 'minute'))
		if (days === 0) return capital(rtf.format(Math.round(diff / HOUR) || Math.sign(diff), 'hour'))
		const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(m.at)
		if (Math.abs(days) === 1) return `${capital(rtf.format(days, 'day'))} ${time}`
		if (days < 0 && days >= -6) return `${new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(m.at)} ${time}`
		return date(otherYear)
	},
	exactTime(value: RelativeInput, locale?: string): string {
		const m = relativeMoment(value)
		if (!m) return ''
		return new Intl.DateTimeFormat(locale, m.day ? { dateStyle: 'full' } : { dateStyle: 'full', timeStyle: 'short' }).format(m.at)
	},
}

/** What a call returns, or the kind of error it throws. */
const outcome = (run: () => string) => {
	try {
		return run()
	} catch (error) {
		return `throws ${(error as Error).name}`
	}
}

/** Runs `fn` with the process in time zone `zone`. */
function inZone<T>(zone: string, fn: () => T): T {
	const was = process.env.TZ
	process.env.TZ = zone
	try {
		return fn()
	} finally {
		if (was === undefined) delete process.env.TZ
		else process.env.TZ = was
	}
}

const ZONES = ['UTC', 'America/New_York', 'Europe/Amsterdam', 'Asia/Kolkata', 'Pacific/Chatham', 'America/St_Johns', 'Australia/Lord_Howe', 'Pacific/Kiritimati', 'Africa/Monrovia', 'America/Los_Angeles', 'Asia/Riyadh', 'Asia/Jakarta', 'Asia/Shanghai', 'Asia/Seoul']
const LOCALES = [undefined, 'en-US', 'en-GB', 'de-DE', 'fr-FR', 'ja-JP', 'ar-EG', 'th-TH-u-ca-buddhist', 'fa-IR', 'hi-IN', 'zh-Hans-CN', 'en-US-u-hc-h23', 'en-u-ca-islamic', 'ar-u-ca-islamic', 'en-u-ca-islamic-rgsa', 'ar-SA-u-ca-islamic-rgsa']
const HOUR = 60 * MIN
const DAY = 24 * HOUR
/** Moments around clock changes, a new year, local mean time (offsets in seconds) and the Gregorian change. */
const NOWS = [
	Date.UTC(2026, 10, 24, 22, 12),
	Date.UTC(2026, 2, 8, 9, 30),
	Date.UTC(2026, 2, 29, 1, 30),
	Date.UTC(2026, 11, 31, 23, 40),
	Date.UTC(1900, 0, 1, 12, 34, 56),
	Date.UTC(1582, 9, 16, 8),
]
const STEPS = [0, 10_000, 44_999, 45_000, MIN, 30 * MIN, 44 * MIN, 45 * MIN, 2 * HOUR, 11 * HOUR, 23 * HOUR, DAY, 2 * DAY, 3 * DAY + 7 * HOUR, 6 * DAY, 7 * DAY, 30 * DAY, 200 * DAY, 400 * DAY, 3650 * DAY]

describe('relativeText and exactTime with kept formatters', () => {
	it('read the same as new formatters for every moment, locale, wording and time zone', () => {
		let compared = 0
		const differ: string[] = []
		for (const zone of ZONES) {
			inZone(zone, () => {
				for (const now of NOWS) {
					const day = (ms: number) => {
						const d = new Date(ms)
						return `${String(d.getFullYear()).padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
					}
					const values: RelativeInput[] = [new Date(now - 3 * DAY), new Date(now + HOUR).toISOString()]
					for (const step of STEPS) for (const at of [now + step, now - step]) values.push(at, day(at))
					for (const locale of LOCALES) {
						for (const value of values) {
							const got = [outcome(() => relativeText(value, now, locale)), outcome(() => exactTime(value, locale))]
							const want = [outcome(() => reference.relativeText(value, now, locale)), outcome(() => reference.exactTime(value, locale))]
							compared++
							if (got[0] !== want[0] || got[1] !== want[1]) differ.push(`${zone} ${locale} ${String(value)} @${now}: ${got} ≠ ${want}`)
						}
					}
				}
			})
		}
		expect(differ.slice(0, 10)).toEqual([])
		expect(compared).toBeGreaterThan(50_000)
	}, 60_000)

	it('follows a change of time zone', () => {
		const at = Date.UTC(2026, 10, 24, 22, 12)
		const newYork = inZone('America/New_York', () => exactTime(at, 'en-US'))
		const kolkata = inZone('Asia/Kolkata', () => exactTime(at, 'en-US'))
		expect(newYork).toBe('Tuesday, November 24, 2026 at 5:12 PM')
		expect(kolkata).toBe('Wednesday, November 25, 2026 at 3:42 AM')
	})

	it('reads the same past the ends of the Date range, and throws as before for a moment beyond it', () => {
		for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC']) {
			inZone(zone, () => {
				for (const at of [8.64e15, -8.64e15, 8.64e15 - HOUR, 1e20]) {
					expect(outcome(() => exactTime(at, 'en-US'))).toBe(outcome(() => reference.exactTime(at, 'en-US')))
					expect(outcome(() => relativeText(at, 0, 'en-US'))).toBe(outcome(() => reference.relativeText(at, 0, 'en-US')))
				}
			})
		}
	})

	it('writes in the locale asked for each time, not one asked for before', () => {
		const at = NOW - 3 * DAY
		for (const locale of ['en-US', 'de-DE', 'en-US', 'ja-JP', undefined, 'de-DE']) {
			expect(relativeText(at, NOW, locale)).toBe(reference.relativeText(at, NOW, locale))
			expect(exactTime(at, locale)).toBe(reference.exactTime(at, locale))
		}
		// The year shown or not: each wording its own formatter.
		expect(relativeText(new Date(2026, 1, 2), NOW, 'en-US')).toBe('Feb 2')
		expect(relativeText(new Date(2025, 1, 2), NOW, 'en-US')).toBe('Feb 2, 2025')
		expect(relativeText(new Date(2026, 1, 2), NOW, 'en-US')).toBe('Feb 2')
	})

	it('reads the same under the astronomical Islamic calendars, whose day follows the real moment', () => {
		const cases: [string, RelativeInput, string][] = [
			['Asia/Riyadh', new Date(2000, 10, 26, 0, 30).getTime(), 'en-u-ca-islamic'],
			['Asia/Riyadh', '2014-10-24', 'ar-u-ca-islamic'],
			['Asia/Riyadh', new Date(2014, 9, 24, 23, 50).getTime(), 'en-u-ca-islamic-rgsa'],
		]
		for (const [zone, value, locale] of cases) {
			inZone(zone, () => {
				const now = new Date(2014, 9, 30).getTime()
				expect(exactTime(value, locale)).toBe(reference.exactTime(value, locale))
				expect(relativeText(value, now, locale)).toBe(reference.relativeText(value, now, locale))
			})
		}
		expect(inZone('Asia/Riyadh', () => exactTime(new Date(2000, 10, 26, 0, 30).getTime(), 'en-u-ca-islamic'))).toBe('Sunday, Shaʻban 30, 1421 AH at 12:30 AM')
	})

	it('follows a change of the default locale from one task to the next', async () => {
		const resolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions
		const made = countFormatters()
		try {
			exactTime(NOW)
			await Promise.resolve()
			made.reset()
			exactTime(NOW)
			expect(made.count, 'the same default: only the defaults are looked up').toBe(1)
			Intl.DateTimeFormat.prototype.resolvedOptions = function () {
				return { ...resolvedOptions.call(this), locale: 'xx-changed' }
			}
			await Promise.resolve()
			made.reset()
			exactTime(NOW)
			expect(made.count, 'a new default: the defaults looked up and a formatter made for it').toBe(2)
		} finally {
			Intl.DateTimeFormat.prototype.resolvedOptions = resolvedOptions
			made.restore()
		}
	})

	it('makes one formatter a task (the defaults looked up) once a locale has its own, and lets go of the least recent past KEPT_LOCALES', async () => {
		const made = countFormatters()
		try {
			const words = [ago(10_000), ago(5 * MIN), ago(3 * HOUR), ago(DAY), ago(3 * DAY), ago(30 * DAY), ago(400 * DAY), '2026-11-20', '2026-01-02']
			const every = (locale: string) => {
				for (const value of words) {
					relativeText(value, NOW, locale)
					exactTime(value, locale)
				}
			}
			every('en-US')
			await Promise.resolve()
			made.reset()
			for (let i = 0; i < 40; i++) every('en-US')
			expect(made.count, 'formatters made for 720 calls in one task in a locale already used').toBe(1)

			const others = ['af', 'bg', 'ca', 'cs', 'da', 'el', 'es', 'et', 'fi', 'hr', 'hu', 'id', 'it', 'lt', 'lv', 'nb', 'nl', 'pl', 'pt', 'ro']
			expect(others.length).toBeGreaterThan(KEPT_LOCALES)
			for (const locale of others) every(locale)
			made.reset()
			every(others[others.length - 1])
			expect(made.count, 'the most recent locale is kept').toBe(0)
			every('en-US')
			expect(made.count, 'the least recent is let go, so what is kept stays bounded').toBeGreaterThan(0)
		} finally {
			made.restore()
		}
	})
})

/** Counts the Intl date and relative-time formatters made while it's on. */
function countFormatters() {
	const { DateTimeFormat, RelativeTimeFormat } = Intl
	const counter = { count: 0, reset: () => (counter.count = 0), restore: () => Object.assign(Intl, { DateTimeFormat, RelativeTimeFormat }) }
	const counted = <T extends abstract new (...args: never[]) => object>(Base: T) =>
		new Proxy(Base, {
			construct(target, args, newTarget) {
				counter.count++
				return Reflect.construct(target, args, newTarget)
			},
			apply(target, thisArg, args) {
				counter.count++
				return Reflect.apply(target as unknown as (...a: unknown[]) => unknown, thisArg, args)
			},
		})
	Object.assign(Intl, { DateTimeFormat: counted(DateTimeFormat), RelativeTimeFormat: counted(RelativeTimeFormat) })
	return counter
}

describe('RelativeTime', () => {
	it('moves on by itself, keeping the old words fading out under the new ones', async () => {
		vi.useFakeTimers({ now: NOW })
		const { container } = render(RelativeTime, { value: NOW - 40_000 })
		const time = container.querySelector('time')!
		expect(time.dataset.slot).toBe('relative-time')
		expect(time.getAttribute('datetime')).toBe(new Date(NOW - 40_000).toISOString())
		expect(time.querySelector('.parasol-rel-now')?.textContent).toBe('Just now')
		vi.advanceTimersByTime(RELATIVE_TICK_MS)
		await tick()
		flushSync()
		expect(time.querySelector('.parasol-rel-now')?.textContent).toBe('1 minute ago')
		expect(time.querySelector('.parasol-rel-old')?.textContent).toBe('Just now')
		expect(time.querySelector('.parasol-rel-old')?.getAttribute('aria-hidden')).toBe('true')
		vi.advanceTimersByTime(1000)
		await tick()
		flushSync()
		expect(time.querySelector('.parasol-rel-old')).toBeNull()
	})
})

describe('ChatMessage at', () => {
	it('shows when it was sent from now, in place of a fixed time', () => {
		vi.useFakeTimers({ now: NOW })
		const { container } = render(ChatMessage, { author: 'Ana', at: NOW - 5 * MIN, text: 'Shipped it.' })
		expect(container.querySelector('.chat-msg-head [data-slot="relative-time"]')?.textContent).toContain('5 minutes ago')
	})
})
