// TimeField's text: seconds shown as a clock or a duration, typed text read back, and the words a
// screen reader says.
import { describe, expect, it } from 'vitest'
import { formatSeconds, parseSeconds, spokenSeconds } from './time'

describe('formatSeconds', () => {
	it('shows a clock, with hours from an hour up', () => {
		expect(formatSeconds(0)).toBe('00:00.0')
		expect(formatSeconds(15.8)).toBe('00:15.8')
		expect(formatSeconds(62.5)).toBe('01:02.5')
		expect(formatSeconds(3723.25, { decimals: 2 })).toBe('1:02:03.25')
		expect(formatSeconds(36000)).toBe('10:00:00.0')
	})

	it('shows hours when asked, and 0 to 3 decimals', () => {
		expect(formatSeconds(62.5, { hours: true })).toBe('0:01:02.5')
		expect(formatSeconds(62.5, { decimals: 0 })).toBe('01:03')
		expect(formatSeconds(62.5, { decimals: 3 })).toBe('01:02.500')
		expect(formatSeconds(1.23456, { decimals: 9 })).toBe('00:01.235')
	})

	it('rounds before it carries, so 59.96 is a whole minute', () => {
		expect(formatSeconds(59.96)).toBe('01:00.0')
		expect(formatSeconds(3599.99)).toBe('1:00:00.0')
	})

	it('shows a duration without the parts that are zero', () => {
		const d = (s: number, decimals?: number) => formatSeconds(s, { format: 'duration', decimals })
		expect(d(45)).toBe('45s')
		expect(d(3.5)).toBe('3.5s')
		expect(d(120)).toBe('2m')
		expect(d(3723.5)).toBe('1h 2m 3.5s')
		expect(d(3605)).toBe('1h 5s')
		expect(d(0)).toBe('0s')
		expect(d(1.25, 3)).toBe('1.25s')
	})

	it('keeps a sign and shows a dash for no number', () => {
		expect(formatSeconds(-62.5)).toBe('-01:02.5')
		expect(formatSeconds(-0.01)).toBe('00:00.0')
		expect(formatSeconds(Number.NaN)).toBe('–')
	})
})

describe('parseSeconds', () => {
	it.each([
		['15.8', 15.8],
		['.5', 0.5],
		['1:02', 62],
		['1:02.5', 62.5],
		['01:02:03.25', 3723.25],
		['00:01:02,500', 62.5],
		['90:00', 5400],
		['90s', 90],
		['1m30s', 90],
		['1m 30s', 90],
		['2m', 120],
		['1h 5m', 3900],
		['1 min 30 sec', 90],
		['1.5h', 5400],
		['1h30', 5400],
		['2m15', 135],
		['250ms', 0.25],
		['  2M ', 120],
		['-1:00', -60],
	])('reads %s', (text, seconds) => {
		expect(parseSeconds(text)).toBeCloseTo(seconds, 9)
	})

	it.each(['', 'soon', '1:', ':30', '1::2', '1:2:3:4', '5x', '1m1m', '30s 5', '1h 2 3', '1..2', '-'])('refuses %j', (text) => {
		expect(parseSeconds(text)).toBeNull()
	})
})

describe('spokenSeconds', () => {
	it('says each part with its unit', () => {
		expect(spokenSeconds(62.5)).toBe('1 minute 2.5 seconds')
		expect(spokenSeconds(3723)).toBe('1 hour 2 minutes 3 seconds')
		expect(spokenSeconds(1)).toBe('1 second')
		expect(spokenSeconds(120)).toBe('2 minutes')
		expect(spokenSeconds(0)).toBe('0 seconds')
		expect(spokenSeconds(-30)).toBe('minus 30 seconds')
	})
})
