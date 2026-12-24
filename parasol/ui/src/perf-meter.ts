/**
 * How a page is keeping up, for a dev readout and a dev tool: every frame's length (requestAnimationFrame), long tasks (over 50 ms
 * on the main thread), layout shifts, the JS heap where the browser tells it (Chrome), and marks
 * the app sets at its own events (`devMark('page')`). No framework: `PerfMeter` collects, the
 * functions below do the math, and a page anywhere (another window too) can run them on batches.
 *
 *   const meter = new PerfMeter(); meter.start()
 *   summarize(meter, performance.now())   → { fps, slowest, long, blocked, shift, heap }
 *   meter.drain()                         → what came in since the last drain (send it elsewhere)
 *
 * Blocked time is Total Blocking Time's: the part of each long task past 50 ms.
 */

/** A frame or a long task: when it started (performance.now()) and how long it took. */
export type PerfSample = { at: number; ms: number }
/** A layout shift: when, and its score. */
export type PerfShift = { at: number; value: number }
/** An app event (`devMark`): when, and its name without the prefix. */
export type PerfMark = { at: number; name: string }
/** The JS heap in use, in bytes, at a moment. */
export type PerfHeap = { at: number; bytes: number }

export type PerfSamples = {
	frames: PerfSample[]
	longTasks: PerfSample[]
	shifts: PerfShift[]
	marks: PerfMark[]
	heap: PerfHeap[]
}

/** What `drain` hands over: everything since the last drain, and the time it was taken. */
export type PerfBatch = PerfSamples & { now: number }

export type PerfSummary = {
	/** Frames drawn in the window, per second. */
	fps: number
	/** The longest frame in the window, ms. */
	slowest: number
	/** Long tasks that ended in the window. */
	long: number
	/** Their time past 50 ms each, ms. */
	blocked: number
	/** Layout shift score in the window. */
	shift: number
	/** The latest heap reading, bytes; null where the browser doesn't tell. */
	heap: number | null
}

/** A long task is one over this; the part past it is blocking time. */
export const LONG_TASK_MS = 50
/** Marks set with `devMark` start with this (so the meter can tell them from others). */
export const MARK_PREFIX = 'parasol:'
/** A frame at or under this is smooth (two 60 Hz frames); over SLOW_FRAME_MS is a visible stall. */
export const GOOD_FRAME_MS = 34
export const SLOW_FRAME_MS = 100

export const blockingOf = (ms: number) => Math.max(0, ms - LONG_TASK_MS)

/** How a frame of this length reads: smooth, a hitch, or a stall. */
export function frameLevel(ms: number): 'good' | 'slow' | 'bad' {
	return ms > SLOW_FRAME_MS ? 'bad' : ms > GOOD_FRAME_MS ? 'slow' : 'good'
}

/** Marks an app event on the performance timeline (a page opened, a view switched), for the meter. */
export function devMark(name: string): void {
	try {
		performance.mark(MARK_PREFIX + name)
	} catch {
		// A browser without User Timing: nothing to mark.
	}
}

/** The samples in (now - windowMs, now]; a sample counts by when it ended. */
function within<T extends { at: number }>(list: readonly T[], from: number, to: number, end: (s: T) => number = (s) => s.at): T[] {
	const out: T[] = []
	for (const s of list) {
		const t = end(s)
		if (t > from && t <= to) out.push(s)
	}
	return out
}

/** The numbers over the last `windowMs` before `now` (one second by default). */
export function summarize(s: Pick<PerfSamples, 'frames' | 'longTasks' | 'shifts' | 'heap'>, now: number, windowMs = 1000): PerfSummary {
	const from = now - windowMs
	const frames = within(s.frames, from, now, (f) => f.at + f.ms)
	const long = within(s.longTasks, from, now, (t) => t.at + t.ms)
	let slowest = 0
	for (const f of frames) if (f.ms > slowest) slowest = f.ms
	let blocked = 0
	for (const t of long) blocked += blockingOf(t.ms)
	let shift = 0
	for (const x of within(s.shifts, from, now)) shift += x.value
	return {
		fps: Math.round((frames.length * 1000) / windowMs),
		slowest,
		long: long.length,
		blocked,
		shift,
		heap: s.heap.length ? s.heap[s.heap.length - 1].bytes : null,
	}
}

/**
 * The span [from, to) cut into `n` equal buckets, each the largest (`max`) or the total (`sum`)
 * of the samples that ended in it, for a chart. With `blocking`, a sample counts its blocking time.
 */
export function buckets(samples: readonly PerfSample[], from: number, to: number, n: number, how: 'max' | 'sum' = 'max', value: (s: PerfSample) => number = (s) => s.ms): number[] {
	const out = new Array<number>(n).fill(0)
	const width = (to - from) / n
	if (!(width > 0)) return out
	for (const s of samples) {
		const end = s.at + s.ms
		if (end < from || end >= to) continue
		const i = Math.min(n - 1, Math.floor((end - from) / width))
		const v = value(s)
		out[i] = how === 'sum' ? out[i] + v : Math.max(out[i], v)
	}
	return out
}

/** The `n` longest samples, longest first (ties keep their order). */
export function worst<T extends { ms: number }>(samples: readonly T[], n: number): T[] {
	return samples
		.map((s, i) => [s, i] as const)
		.sort((a, b) => b[0].ms - a[0].ms || a[1] - b[1])
		.slice(0, n)
		.map(([s]) => s)
}

/** Drops the samples that ended before `t` (each list is in time order). */
export function trimBefore<T extends { at: number; ms?: number }>(list: T[], t: number): void {
	let i = 0
	while (i < list.length && list[i].at + (list[i].ms ?? 0) < t) i++
	if (i) list.splice(0, i)
}

const emptySamples = (): PerfSamples => ({ frames: [], longTasks: [], shifts: [], marks: [], heap: [] })

/** Adds a batch's samples to `into` (a recording, or a page's copy of another window's meter). */
export function append(into: PerfSamples, b: PerfSamples): void {
	into.frames.push(...b.frames)
	into.longTasks.push(...b.longTasks)
	into.shifts.push(...b.shifts)
	into.marks.push(...b.marks)
	into.heap.push(...b.heap)
}

/** A captured span: its samples, from `start` to `end` (performance.now() of the window it ran in). */
export type PerfRecording = PerfSamples & { start: number; end: number }

/** One row of a recording's report: times from the recording's start, ms. */
export type PerfEvent = { kind: 'frame' | 'long-task' | 'shift' | 'mark'; at: number; ms: number; name: string }

/** The `n` worst frames that weren't smooth (over GOOD_FRAME_MS); the slowest few when all were. */
export function slowFrames(frames: readonly PerfSample[], n: number): PerfSample[] {
	const slow = worst(
		frames.filter((f) => f.ms > GOOD_FRAME_MS),
		n,
	)
	return slow.length ? slow : worst(frames, Math.min(n, 3))
}

/**
 * A recording read for people: its worst `n` frames (the slow ones: slowFrames) and every long task, layout shift and mark,
 * each at its time from the start, in time order; and its summary over the whole span.
 */
export function report(r: PerfRecording, n = 20): { events: PerfEvent[]; summary: PerfSummary & { frames: number; seconds: number } } {
	const t = (at: number) => Math.max(0, at - r.start)
	const events: PerfEvent[] = [
		...slowFrames(r.frames, n).map((f): PerfEvent => ({ kind: 'frame', at: t(f.at), ms: f.ms, name: `Frame (${frameLevel(f.ms) === 'good' ? 'smooth' : frameLevel(f.ms) === 'slow' ? 'slow' : 'stall'})` })),
		...r.longTasks.map((l): PerfEvent => ({ kind: 'long-task', at: t(l.at), ms: l.ms, name: `Long task, ${Math.round(blockingOf(l.ms))} ms blocked` })),
		...r.shifts.map((s): PerfEvent => ({ kind: 'shift', at: t(s.at), ms: 0, name: `Layout shift ${s.value.toFixed(3)}` })),
		...r.marks.map((m): PerfEvent => ({ kind: 'mark', at: t(m.at), ms: 0, name: m.name })),
	].sort((a, b) => a.at - b.at)
	const span = Math.max(1, r.end - r.start)
	return { events, summary: { ...summarize(r, r.end, span), frames: r.frames.length, seconds: span / 1000 } }
}

type Memory = { usedJSHeapSize: number }

/**
 * Collects frames, long tasks, layout shifts, marks and heap readings while started. Keeps the last
 * `keepMs` of each (for `summarize`), and everything since the last `drain` for whoever reads it.
 * Starting twice is one start; `stop` ends the frame loop and the observers.
 */
export class PerfMeter implements PerfSamples {
	frames: PerfSample[] = []
	longTasks: PerfSample[] = []
	shifts: PerfShift[] = []
	marks: PerfMark[] = []
	heap: PerfHeap[] = []
	readonly keepMs: number
	#pending = emptySamples()
	#raf = 0
	#last = 0
	#heapTimer: ReturnType<typeof setInterval> | undefined
	#observers: PerformanceObserver[] = []
	#onVisible = () => (this.#last = 0)

	constructor({ keepMs = 60_000 }: { keepMs?: number } = {}) {
		this.keepMs = keepMs
	}

	get running() {
		return this.#raf !== 0
	}

	start(): void {
		if (this.running || typeof requestAnimationFrame === 'undefined') return
		this.#last = 0
		const tick = (now: number) => {
			this.#raf = requestAnimationFrame(tick)
			// The first frame after a start or a hidden tab has nothing to measure from.
			if (this.#last) this.add('frames', { at: this.#last, ms: now - this.#last })
			this.#last = now
		}
		this.#raf = requestAnimationFrame(tick)
		document.addEventListener('visibilitychange', this.#onVisible)
		this.#observe('longtask', (e) => this.add('longTasks', { at: e.startTime, ms: e.duration }))
		this.#observe('layout-shift', (e) => {
			const s = e as PerformanceEntry & { value: number; hadRecentInput: boolean }
			if (!s.hadRecentInput) this.add('shifts', { at: s.startTime, value: s.value })
		})
		this.#observe('mark', (e) => {
			if (e.name.startsWith(MARK_PREFIX)) this.add('marks', { at: e.startTime, name: e.name.slice(MARK_PREFIX.length) })
		})
		const memory = (performance as Performance & { memory?: Memory }).memory
		if (memory) {
			const read = () => this.add('heap', { at: performance.now(), bytes: (performance as Performance & { memory: Memory }).memory.usedJSHeapSize })
			read()
			this.#heapTimer = setInterval(read, 1000)
		}
	}

	stop(): void {
		if (this.#raf) cancelAnimationFrame(this.#raf)
		this.#raf = 0
		clearInterval(this.#heapTimer)
		document.removeEventListener('visibilitychange', this.#onVisible)
		for (const o of this.#observers) o.disconnect()
		this.#observers = []
	}

	/** Adds a sample (the observers and the frame loop call this; tests do too). */
	add<K extends keyof PerfSamples>(kind: K, sample: PerfSamples[K][number]): void {
		;(this[kind] as PerfSamples[K][number][]).push(sample)
		;(this.#pending[kind] as PerfSamples[K][number][]).push(sample)
		const end = 'ms' in sample ? sample.at + sample.ms : sample.at
		const old = this[kind][0]
		if (old && old.at < end - this.keepMs * 1.5) trimBefore(this[kind] as { at: number }[], end - this.keepMs)
		// Nobody draining: keep no more than the window.
		const p = this.#pending[kind][0]
		if (p && p.at < end - this.keepMs * 1.5) trimBefore(this.#pending[kind] as { at: number }[], end - this.keepMs)
	}

	/** Everything that came in since the last drain. */
	drain(): PerfBatch {
		const out = { ...this.#pending, now: performance.now() }
		this.#pending = emptySamples()
		return out
	}

	#observe(type: string, fn: (e: PerformanceEntry) => void) {
		if (typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes(type)) return
		const o = new PerformanceObserver((list) => {
			for (const e of list.getEntries()) fn(e)
		})
		o.observe({ type, buffered: false })
		this.#observers.push(o)
	}
}
