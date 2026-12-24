// The writing timer's store, with the clock faked: a session ends when its time
// runs out, a reload mid-session pauses it (or carries on, or stops it), a sleep past the end
// finishes it without the chime, pause and resume don't count the pause, and the end chime starts
// 8 seconds before zero (or part-way in, when resumed inside those seconds).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWritingTimer, sessionDuration, sessionsSummary, sessionText, timerSeconds, type TimerOptions, type TimerPlayer, type TimerSession } from './timer.svelte'

const KEY = 'test:timer'
const T0 = Date.UTC(2026, 2, 3, 14, 15, 0)

let played: { url: string; at: number }[]
let stopped: string[]
const player: TimerPlayer = (url) => ({ play: (at) => played.push({ url, at }), stop: () => stopped.push(url) })
const sounds = { start: 'start.mp3', end: 'end.mp3' }

let made: ReturnType<typeof createWritingTimer>[] = []
const make = (opts: TimerOptions = {}) => {
	const t = createWritingTimer({ storageKey: KEY, player, ...opts })
	made.push(t)
	return t
}

beforeEach(() => {
	vi.useFakeTimers()
	vi.setSystemTime(T0)
	localStorage.clear()
	sessionStorage.clear()
	played = []
	stopped = []
})
afterEach(() => {
	for (const t of made) t.destroy()
	made = []
	vi.useRealTimers()
})

const sec = (n: number) => vi.advanceTimersByTime(n * 1000)

describe('a session', () => {
	it('counts down from 25:00 and logs a completed session at zero', () => {
		const sessions: TimerSession[] = []
		const t = make({ onfinish: (s) => sessions.push(s) })
		expect(t.state).toBe('idle')
		expect(t.remaining).toBe(25 * 60)
		t.start()
		expect(t.state).toBe('running')
		sec(61)
		expect(t.remaining).toBe(25 * 60 - 61)
		sec(25 * 60 - 61)
		expect(t.state).toBe('idle')
		expect(sessions).toEqual([{ startedAt: new Date(T0).toISOString(), endedAt: new Date(T0 + 1500_000).toISOString(), minutes: 25, seconds: 1500, completed: true }])
		expect(t.last).toEqual(sessions[0])
	})

	it('keeps lengths within 1 to 180 minutes', () => {
		expect(timerSeconds(10)).toBe(60)
		expect(timerSeconds(200 * 60)).toBe(180 * 60)
		expect(timerSeconds(Number.NaN)).toBe(1500)
		const t = make()
		t.setDuration(90 * 60 + 30)
		expect(t.duration).toBe(5430)
	})

	it('does not count a pause, and logs a stop as not completed', () => {
		const sessions: TimerSession[] = []
		const t = make({ onfinish: (s) => sessions.push(s) })
		t.start(10 * 60)
		sec(120)
		t.pause()
		expect(t.state).toBe('paused')
		sec(600) // ten minutes away from the desk
		expect(t.remaining).toBe(480)
		t.resume()
		sec(65)
		expect(t.remaining).toBe(415)
		t.stop()
		expect(t.state).toBe('idle')
		expect(sessions[0]).toMatchObject({ minutes: 10, seconds: 185, completed: false })
		expect(sessions[0].endedAt).toBe(new Date(T0 + (120 + 600 + 65) * 1000).toISOString())
	})

	it('toggle starts, pauses and resumes', () => {
		const t = make()
		t.toggle()
		expect(t.state).toBe('running')
		t.toggle()
		expect(t.state).toBe('paused')
		t.toggle()
		expect(t.state).toBe('running')
	})
})

describe('reload and sleep', () => {
	it('a reload mid-session pauses it at what was left when the page went away, and asks', () => {
		const a = make()
		a.start(25 * 60)
		sec(300)
		window.dispatchEvent(new Event('pagehide'))
		a.destroy()
		sec(120) // the page is gone for two minutes
		const b = make()
		expect(b.state).toBe('paused')
		expect(b.interrupted).toBe(true)
		expect(b.remaining).toBe(20 * 60)
		b.resume()
		expect(b.interrupted).toBe(false)
		sec(60)
		expect(b.remaining).toBe(19 * 60)
	})

	it('onReload continue keeps counting through the reload, and finishes when it ran out', () => {
		const sessions: TimerSession[] = []
		const a = make()
		a.start(5 * 60)
		sec(60)
		a.destroy()
		sec(60)
		const b = make({ onReload: 'continue', onfinish: (s) => sessions.push(s) })
		expect(b.state).toBe('running')
		expect(b.remaining).toBe(180)
		b.destroy()
		sec(600) // closed past the end
		const c = make({ onReload: 'continue', onfinish: (s) => sessions.push(s) })
		expect(c.state).toBe('idle')
		expect(sessions).toHaveLength(1)
		expect(sessions[0]).toMatchObject({ completed: true, seconds: 300, endedAt: new Date(T0 + 300_000).toISOString() })
	})

	it('onReload stop ends it as not completed', () => {
		const sessions: TimerSession[] = []
		const a = make()
		a.start(5 * 60)
		sec(90)
		window.dispatchEvent(new Event('pagehide'))
		a.destroy()
		sec(30)
		const b = make({ onReload: 'stop', onfinish: (s) => sessions.push(s) })
		expect(b.state).toBe('idle')
		expect(sessions[0]).toMatchObject({ completed: false, seconds: 90 })
	})

	it('a paused session stays paused across a reload', () => {
		const a = make()
		a.start(300)
		sec(100)
		a.pause()
		a.destroy()
		sec(5000)
		const b = make()
		expect(b.state).toBe('paused')
		expect(b.interrupted).toBe(false)
		expect(b.remaining).toBe(200)
	})

	it('a sleep past the end finishes on waking, ended when it ran out, without the end chime', () => {
		const sessions: TimerSession[] = []
		const t = make({ sounds, onfinish: (s) => sessions.push(s) })
		t.setSound(true)
		t.start(120)
		sec(30)
		// The Mac sleeps: no timers run, the clock jumps.
		vi.setSystemTime(T0 + 30_000 + 3600_000)
		document.dispatchEvent(new Event('visibilitychange'))
		expect(t.state).toBe('idle')
		expect(sessions[0]).toMatchObject({ completed: true, seconds: 120, endedAt: new Date(T0 + 120_000).toISOString() })
		sec(5) // the overdue chime timer fires now: the moment has gone
		expect(played.filter((p) => p.url === 'end.mp3')).toEqual([])
	})

	it('a sleep that ends before zero just catches up', () => {
		const t = make()
		t.start(600)
		vi.setSystemTime(T0 + 240_000)
		document.dispatchEvent(new Event('visibilitychange'))
		expect(t.state).toBe('running')
		expect(t.remaining).toBe(360)
	})

	it('remembers the length and Play sounds', () => {
		const a = make()
		a.setDuration(45 * 60)
		a.setSound(true)
		a.destroy()
		const b = make()
		expect(b.duration).toBe(45 * 60)
		expect(b.sound).toBe(true)
		expect(b.state).toBe('idle')
	})

	it('perTab: another tab starts its own session with the shared length and sounds; a reload of the tab still asks', () => {
		const a = make({ perTab: true })
		a.setDuration(30 * 60)
		a.setSound(true)
		a.start()
		sec(300)
		window.dispatchEvent(new Event('pagehide'))
		// Another tab: its own sessionStorage, the same localStorage.
		const tab = sessionStorage.getItem(KEY)
		sessionStorage.clear()
		const other = make({ perTab: true })
		expect(other.state).toBe('idle')
		expect(other.interrupted).toBe(false)
		expect(other.duration).toBe(30 * 60)
		expect(other.sound).toBe(true)
		expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ duration: 30 * 60, sound: true, state: 'idle' })
		// Back in the first tab, a reload picks its own session up.
		other.destroy()
		a.destroy()
		sessionStorage.setItem(KEY, tab!)
		const b = make({ perTab: true })
		expect(b.state).toBe('paused')
		expect(b.interrupted).toBe(true)
		expect(b.remaining).toBe(25 * 60)
	})

	it('keeps nothing without a storage key, and ignores a broken save', () => {
		const a = createWritingTimer({ player })
		made.push(a)
		a.start()
		const b = createWritingTimer({ player })
		made.push(b)
		expect(b.state).toBe('idle')
		localStorage.setItem(KEY, '{not json')
		expect(make().state).toBe('idle')
	})
})

describe('sounds', () => {
	it('play only when the app gave them and Play sounds is on', () => {
		const t = make({ sounds })
		expect(t.hasSounds).toBe(true)
		expect(make({ storageKey: 'other' }).hasSounds).toBe(false)
		t.start(60)
		expect(played).toEqual([])
		sec(60)
		expect(played).toEqual([])
		t.setSound(true)
		t.start(60)
		expect(played).toEqual([{ url: 'start.mp3', at: 0 }])
	})

	it('the end chime starts 8 seconds before zero, once', () => {
		const t = make({ sounds })
		t.setSound(true)
		t.start(60)
		sec(51)
		expect(played.filter((p) => p.url === 'end.mp3')).toEqual([])
		sec(1)
		expect(played.filter((p) => p.url === 'end.mp3')).toEqual([{ url: 'end.mp3', at: 0 }])
		sec(8)
		expect(t.state).toBe('idle')
		expect(played.filter((p) => p.url === 'end.mp3')).toHaveLength(1)
		expect(stopped).toEqual([])
	})

	it('takes its own lead', () => {
		const t = make({ sounds: { end: 'end.mp3', endLead: 3 } })
		t.setSound(true)
		t.start(60)
		sec(56)
		expect(played).toEqual([])
		sec(1)
		expect(played).toEqual([{ url: 'end.mp3', at: 0 }])
	})

	it('stops the chime on pause and Stop, and a resume inside the lead plays it from the matching point', () => {
		const t = make({ sounds })
		t.setSound(true)
		t.start(60)
		sec(55) // 5 s left: the chime is 3 s in
		expect(played.at(-1)).toEqual({ url: 'end.mp3', at: 0 })
		t.pause()
		expect(stopped).toEqual(['end.mp3'])
		t.resume()
		expect(played.at(-1)).toEqual({ url: 'end.mp3', at: 3 })
		t.stop()
		expect(stopped).toEqual(['end.mp3', 'end.mp3'])
	})

	it('a reload inside the lead, resumed, picks the chime up part-way in', () => {
		const a = make({ sounds })
		a.setSound(true)
		a.start(60)
		sec(54)
		window.dispatchEvent(new Event('pagehide'))
		a.destroy()
		played = []
		const b = make({ sounds })
		expect(b.state).toBe('paused')
		b.resume()
		expect(played).toEqual([{ url: 'end.mp3', at: 2 }])
	})
})

describe('the session log', () => {
	const s = (seconds: number, completed: boolean, minutes = 25): TimerSession => ({ startedAt: new Date(T0).toISOString(), endedAt: new Date(T0 + seconds * 1000).toISOString(), minutes, seconds, completed })

	it('writes durations as minutes and padded seconds', () => {
		expect(sessionDuration(725)).toBe('12m 05s')
		expect(sessionDuration(45)).toBe('45s')
		expect(sessionDuration(3900)).toBe('1h 05m')
	})

	it('writes a row and the summary', () => {
		expect(sessionText(s(725, false), 'en-US')).toMatch(/^Mar 3 at \d{1,2}:15 [AP]M · 12m 05s of 25m$/)
		expect(sessionText(s(5400, true, 90), 'en-US')).toMatch(/· 1h 30m of 1h 30m$/)
		expect(sessionsSummary([])).toBe('No sessions yet')
		expect(sessionsSummary([s(1500, true), s(2400, true), s(0, false)])).toBe('1h 05m total · 2 of 3 completed')
	})
})
