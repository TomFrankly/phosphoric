import { describe, expect, it } from 'vitest'
import { append, blockingOf, buckets, frameLevel, PerfMeter, report, slowFrames, summarize, trimBefore, worst, type PerfSamples } from './perf-meter'
import { readoutLines } from './perf-readout'

const empty = (): PerfSamples => ({ frames: [], longTasks: [], shifts: [], marks: [], heap: [] })

/** `n` frames of `ms` each, back to back from `start`. */
function frames(start: number, n: number, ms: number) {
	return Array.from({ length: n }, (_, i) => ({ at: start + i * ms, ms }))
}

describe('summarize', () => {
	it('counts the frames that ended in the last second as fps, and finds the slowest', () => {
		const s = empty()
		s.frames = [...frames(0, 60, 1000 / 60)]
		s.frames[30] = { ...s.frames[30], ms: 40 }
		const r = summarize(s, 1000)
		expect(r.fps).toBe(60)
		expect(r.slowest).toBe(40)
	})

	it('leaves out frames that ended before the window', () => {
		const s = empty()
		s.frames = frames(0, 100, 20)
		expect(summarize(s, 2000).fps).toBe(50)
		expect(summarize(s, 3000).fps).toBe(0)
	})

	it('counts long tasks by when they ended, and blocked time as the part past 50 ms', () => {
		const s = empty()
		s.longTasks = [
			{ at: 100, ms: 80 }, // 30 blocked
			{ at: 500, ms: 200 }, // 150 blocked
			{ at: -500, ms: 600 }, // ends at 100: in the window
			{ at: -900, ms: 60 }, // ends at -840: out
		]
		const r = summarize(s, 1000)
		expect(r.long).toBe(3)
		expect(r.blocked).toBe(30 + 150 + 550)
	})

	it('adds up layout shifts in the window and takes the latest heap', () => {
		const s = empty()
		s.shifts = [
			{ at: 10, value: 0.1 },
			{ at: 900, value: 0.02 },
			{ at: -10, value: 1 },
		]
		s.heap = [
			{ at: 0, bytes: 10 },
			{ at: 500, bytes: 20 },
		]
		const r = summarize(s, 1000)
		expect(r.shift).toBeCloseTo(0.12)
		expect(r.heap).toBe(20)
		expect(summarize(empty(), 1000).heap).toBeNull()
	})
})

describe('math', () => {
	it('blocking time is zero up to 50 ms', () => {
		expect(blockingOf(30)).toBe(0)
		expect(blockingOf(50)).toBe(0)
		expect(blockingOf(75)).toBe(25)
	})

	it('reads a frame as smooth, slow or a stall', () => {
		expect(frameLevel(16)).toBe('good')
		expect(frameLevel(34)).toBe('good')
		expect(frameLevel(50)).toBe('slow')
		expect(frameLevel(101)).toBe('bad')
	})

	it('buckets samples by when they ended: the largest, or the total', () => {
		const samples = [
			{ at: 0, ms: 10 }, // ends 10: bucket 0
			{ at: 10, ms: 30 }, // ends 40: bucket 0
			{ at: 100, ms: 20 }, // ends 120: bucket 1
			{ at: 390, ms: 20 }, // ends 410: out
		]
		expect(buckets(samples, 0, 400, 4)).toEqual([30, 20, 0, 0])
		expect(buckets(samples, 0, 400, 4, 'sum')).toEqual([40, 20, 0, 0])
		expect(buckets(samples, 0, 400, 4, 'sum', (s) => blockingOf(s.ms))).toEqual([0, 0, 0, 0])
		expect(buckets(samples, 5, 5, 3)).toEqual([0, 0, 0])
	})

	it('finds the worst samples, longest first, ties in order', () => {
		const list = [
			{ at: 0, ms: 5 },
			{ at: 1, ms: 40 },
			{ at: 2, ms: 40 },
			{ at: 3, ms: 90 },
		]
		expect(worst(list, 3).map((s) => s.at)).toEqual([3, 1, 2])
	})

	it('trims what ended before a time', () => {
		const list = [
			{ at: 0, ms: 10 },
			{ at: 20, ms: 10 },
			{ at: 40, ms: 10 },
		]
		trimBefore(list, 25)
		expect(list.map((s) => s.at)).toEqual([20, 40])
	})
})

describe('report', () => {
	it('lists the worst frames and every long task, shift and mark from the start, in time order', () => {
		const r = { ...empty(), start: 1000, end: 3000 }
		append(r, { ...empty(), frames: [{ at: 1100, ms: 16 }, { at: 1500, ms: 120 }, { at: 1700, ms: 45 }], longTasks: [{ at: 1490, ms: 110 }], marks: [{ at: 1400, name: 'page' }], shifts: [{ at: 2000, value: 0.05 }] })
		const { events, summary } = report(r, 2)
		// Of the frames only the slow ones (120 and 45 ms), not the smooth 16 ms one.
		expect(events.map((e) => [e.kind, e.at])).toEqual([
			['mark', 400],
			['long-task', 490],
			['frame', 500],
			['frame', 700],
			['shift', 1000],
		])
		expect(events.find((e) => e.kind === 'long-task')!.name).toBe('Long task, 60 ms blocked')
		expect(summary.frames).toBe(3)
		expect(summary.seconds).toBe(2)
		expect(summary.slowest).toBe(120)
	})
})

describe('slowFrames', () => {
	it('keeps the frames over 34 ms, worst first, or the slowest few when every frame was smooth', () => {
		const smooth = frames(0, 10, 16)
		expect(slowFrames(smooth, 5)).toHaveLength(3)
		const mixed = [...smooth, { at: 200, ms: 50 }, { at: 300, ms: 90 }]
		expect(slowFrames(mixed, 5).map((f) => f.ms)).toEqual([90, 50])
	})
})

describe('PerfMeter', () => {
	it('hands over what came in since the last drain, and keeps a window for summaries', () => {
		const m = new PerfMeter({ keepMs: 1000 })
		m.add('frames', { at: 0, ms: 16 })
		m.add('longTasks', { at: 5, ms: 70 })
		const first = m.drain()
		expect(first.frames).toHaveLength(1)
		expect(first.longTasks).toHaveLength(1)
		expect(m.drain().frames).toHaveLength(0)
		// Much later: the old ones go from the window.
		m.add('frames', { at: 5000, ms: 16 })
		expect(m.frames).toEqual([{ at: 5000, ms: 16 }])
	})
})

describe('readoutLines', () => {
	it('draws three fixed-width lines', () => {
		const lines = readoutLines({ fps: 58, slowest: 41.6, long: 1, blocked: 23.4, shift: 0.0123, heap: 52 * 1048576 })
		expect(lines).toEqual([' 58 fps   slowest   42 ms', '  1 long     23 ms blocked', 'CLS 0.012  heap 52 MB'])
		expect(readoutLines({ fps: 0, slowest: 0, long: 0, blocked: 0, shift: 0, heap: null })[2]).toBe('CLS 0.000  heap –')
	})
})
