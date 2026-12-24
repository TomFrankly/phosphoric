/**
 * A toast's dismiss timer that can pause. It keeps the time left, so a toast hovered or focused
 * for ten seconds still has the rest of its time when the pointer or focus leaves.
 *
 * No Svelte here: the store drives it and `toast-timer.test.ts` runs it on fake timers.
 */

export type ToastClock = {
	now: () => number
	setTimeout: (fn: () => void, ms: number) => unknown
	clearTimeout: (handle: unknown) => void
}

export const realClock: ToastClock = {
	now: () => performance.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export class ToastTimer {
	/** Total time, in ms. `Infinity` never expires (loading and sticky toasts). */
	duration: number
	#left: number
	#startedAt = 0
	#handle: unknown = null
	#running = false
	#done = false
	#onExpire: () => void
	#clock: ToastClock

	constructor(duration: number, onExpire: () => void, clock: ToastClock = realClock) {
		this.duration = duration
		this.#left = duration
		this.#onExpire = onExpire
		this.#clock = clock
	}

	get running() {
		return this.#running
	}

	get expired() {
		return this.#done
	}

	/** Time left, in ms, counting the time run since the last start or resume. */
	get remaining() {
		if (!this.#running) return this.#left
		return Math.max(0, this.#left - (this.#clock.now() - this.#startedAt))
	}

	/** Time used so far, in ms (drives the countdown bar's offset). */
	get elapsed() {
		return Number.isFinite(this.duration) ? this.duration - this.remaining : 0
	}

	/** Starts or resumes. Does nothing while running, after expiring, or for an endless timer. */
	resume() {
		if (this.#running || this.#done || !Number.isFinite(this.#left)) return
		this.#running = true
		this.#startedAt = this.#clock.now()
		this.#handle = this.#clock.setTimeout(() => this.#expire(), this.#left)
	}

	pause() {
		if (!this.#running) return
		this.#left = this.remaining
		this.#running = false
		this.#clock.clearTimeout(this.#handle)
		this.#handle = null
	}

	/** Starts over with a new length (a promise toast that settles, or the same message again). */
	reset(duration = this.duration, run = true) {
		this.stop()
		this.duration = duration
		this.#left = duration
		this.#done = false
		if (run) this.resume()
	}

	stop() {
		if (this.#handle != null) this.#clock.clearTimeout(this.#handle)
		this.#handle = null
		this.#running = false
	}

	#expire() {
		this.#handle = null
		this.#running = false
		this.#left = 0
		this.#done = true
		this.#onExpire()
	}
}
