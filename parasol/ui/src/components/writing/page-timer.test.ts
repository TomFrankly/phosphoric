// The writing timer's sessions go on the page they were started on,
// with a fake clock and no sounds.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPageTimer, localSessionLog } from './page-timer.svelte'
import type { TimerSession, WritingTimer } from './timer.svelte'

const silent = () => ({ play() {}, stop() {} })
let made: WritingTimer[] = []

beforeEach(() => {
	vi.useFakeTimers()
	vi.setSystemTime(Date.parse('2026-12-03T10:00:00Z'))
	localStorage.clear()
})
afterEach(() => {
	for (const t of made) t.destroy()
	made = []
	vi.useRealTimers()
})

function rig(key: string) {
	const at = { open: 'doc-a' as string | null, done: [] as TimerSession[] }
	const log = localSessionLog(`${key}:log`)
	const make = () => {
		const t = createPageTimer({ storageKey: key, player: silent, log, openPage: () => at.open, done: (s) => at.done.push(s) })
		made.push(t)
		return t
	}
	return { at, log, make }
}

describe('createPageTimer', () => {
	it('a stopped session goes on the page it was started on, not the one open when it stopped', () => {
		const { at, log, make } = rig('test:timer-1')
		const timer = make()
		timer.start(25 * 60)
		expect(log.startedOn()).toBe('doc-a')
		at.open = 'doc-b'
		vi.advanceTimersByTime(10 * 60_000)
		timer.stop()
		const [s] = log.of('doc-a')
		expect([s?.minutes, s?.seconds, s?.completed]).toEqual([25, 600, false])
		expect(log.of('doc-b')).toHaveLength(0)
		expect(log.startedOn()).toBe(null)
		expect(at.done).toHaveLength(0)
	})

	it('a session that ran out while the page was away lands on its page after the reload', () => {
		const { at, log, make } = rig('test:timer-2')
		const before = make()
		at.open = 'doc-c'
		before.start(5 * 60)
		before.destroy()
		made = made.filter((t) => t !== before)
		vi.setSystemTime(Date.now() + 60 * 60_000)
		at.open = 'doc-d'
		const after = make()
		expect(after.state).toBe('idle')
		const [s] = log.of('doc-c')
		expect([s?.seconds, s?.completed]).toEqual([300, true])
		expect(log.of('doc-d')).toHaveLength(0)
		expect(at.done).toHaveLength(1)
	})

	it('pausing and resuming keeps the page noted at Start', () => {
		const { at, log, make } = rig('test:timer-3')
		const timer = make()
		at.open = 'doc-e'
		timer.start(60)
		timer.pause()
		at.open = 'doc-f'
		timer.start()
		expect([timer.state, log.startedOn()]).toEqual(['running', 'doc-e'])
		timer.stop()
		expect(log.of('doc-e')).toHaveLength(1)
	})

	it('a deleted page’s sessions go with it', () => {
		const log = localSessionLog('test:timer-4')
		const s = (n: number): TimerSession => ({ startedAt: new Date(n * 1000).toISOString(), endedAt: new Date(n * 1000 + 60_000).toISOString(), minutes: 1, seconds: 60, completed: true })
		for (let n = 0; n < 3; n++) log.add('doc-g', s(n))
		expect(log.of('doc-g')).toHaveLength(3)
		log.forget('doc-g')
		expect(log.of('doc-g')).toHaveLength(0)
	})
})
