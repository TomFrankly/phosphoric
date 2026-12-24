/**
 * Spinner timing (the `delay-spinner` flourish): a loader shows only once a wait has lasted
 * `delay` (300ms), and once shown it stays at least `minVisible` (500ms). A quick save shows
 * nothing; a medium one never flashes a spinner for a frame.
 *
 *   const busy = useDelayedBusy(() => saving)        // in a component
 *   {#if busy.current}<Spinner />{/if}
 *
 * The timing itself is `DelayedBusy`, a plain class with an injectable clock, for code outside a
 * component (the Toaster's `promise`). Whatever is waiting stays blocked for the whole wait, shown
 * or not (a pending Button is aria-disabled from the first moment); only the drawing waits.
 * Screen readers get `aria-busy` at once, too.
 */

/** How long a wait lasts before its loader shows. */
export const BUSY_DELAY_MS = 300
/** Once shown, a loader stays at least this long. */
export const BUSY_MIN_VISIBLE_MS = 500

export type BusyClock = {
	now(): number
	setTimeout(fn: () => void, ms: number): unknown
	clearTimeout(handle: unknown): void
}

const realClock: BusyClock = {
	now: () => Date.now(),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export type DelayedBusyOptions = {
	/** ms a wait lasts before the loader shows. Default 300. */
	delay?: number
	/** ms the loader stays once shown. Default 500. */
	minVisible?: number
	clock?: BusyClock
}

export class DelayedBusy {
	/** Whether the loader is drawn now. */
	shown = false
	#pending = false
	#shownAt = 0
	#showTimer: unknown = null
	#hideTimer: unknown = null
	#settled: (() => void)[] = []
	#delay: number
	#min: number
	#clock: BusyClock
	#onChange: (shown: boolean) => void

	constructor(onChange: (shown: boolean) => void = () => {}, options: DelayedBusyOptions = {}) {
		this.#onChange = onChange
		this.#delay = options.delay ?? BUSY_DELAY_MS
		this.#min = options.minVisible ?? BUSY_MIN_VISIBLE_MS
		this.#clock = options.clock ?? realClock
	}

	/** The wait started (true) or ended (false). */
	set(pending: boolean) {
		if (pending === this.#pending) return
		this.#pending = pending
		if (pending) {
			// Back to waiting while the loader is still held: it just stays.
			this.#clear('hide')
			if (!this.shown) this.#showTimer = this.#clock.setTimeout(() => this.#show(), this.#delay)
			return
		}
		this.#clear('show')
		if (!this.shown) return this.#flush()
		const left = Math.max(0, this.#min - (this.#clock.now() - this.#shownAt))
		if (left === 0) this.#hide()
		else this.#hideTimer = this.#clock.setTimeout(() => this.#hide(), left)
	}

	/** Ends the wait and runs `then` once the loader is gone: at once when it never showed. */
	settle(then: () => void) {
		this.#settled.push(then)
		this.set(false)
		if (!this.#pending && !this.shown) this.#flush()
	}

	destroy() {
		this.#clear('show')
		this.#clear('hide')
		this.#settled = []
	}

	#show() {
		this.#showTimer = null
		this.shown = true
		this.#shownAt = this.#clock.now()
		this.#onChange(true)
	}

	#hide() {
		this.#hideTimer = null
		this.shown = false
		this.#onChange(false)
		this.#flush()
	}

	#flush() {
		const waiting = this.#settled
		this.#settled = []
		for (const fn of waiting) fn()
	}

	#clear(which: 'show' | 'hide') {
		const key = which === 'show' ? this.#showTimer : this.#hideTimer
		if (key != null) this.#clock.clearTimeout(key)
		if (which === 'show') this.#showTimer = null
		else this.#hideTimer = null
	}
}

/**
 * Whether to draw a loader for `pending()`, by the two timing rules. Call it during a component's
 * setup; it follows `pending` and stops its timers when the component goes.
 */
export function useDelayedBusy(pending: () => boolean, options: Omit<DelayedBusyOptions, 'clock'> = {}): { readonly current: boolean } {
	let shown = $state(false)
	const busy = new DelayedBusy((next) => (shown = next), options)
	$effect(() => {
		busy.set(pending())
	})
	$effect(() => () => busy.destroy())
	return {
		get current() {
			return shown
		},
	}
}
