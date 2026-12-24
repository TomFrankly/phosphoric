/**
 * The one way the kit saves (`@parasolui/ui/unsaved`): saveQueue, persistSource and QuerySource each
 * run their saves through a SaveLine.
 *
 * - One save at a time. What changes meanwhile goes next, so an older save never lands on a newer one.
 * - A change waits for a quiet moment (`saveAfter`), but never longer than `longest`: typing without a
 *   pause is saved too.
 * - A failed save is tried again by itself, later each time (1 s, 2 s, … a minute) and as soon as the browser is
 *   back online, for as long as anything is unsaved.
 * - `error` stays until everything is saved. A save that hasn't answered in 15 s counts as one until it does.
 */

/** How long typing without a pause goes unsaved, at most (ms). */
export const LONGEST_WAIT = 1500
/** A save that takes longer than this is said (ms). It's still waited for: a second one could land before it. */
const NO_ANSWER = 15_000

export type SaveLineOptions = {
	/** Something is waiting to be saved. */
	waiting: () => boolean
	/** Saves what's waiting. Throws (or rejects) when some of it didn't save, with that waiting again. */
	send: () => unknown
	/** How long (ms) after the last change it's saved. */
	saveAfter?: number
	/** Called when saving starts failing (again if it fails after working once more). */
	onError?: (error: unknown) => void
}

export class SaveLine {
	#error = $state.raw<unknown>(null)
	#o: SaveLineOptions
	#running: Promise<void> | null = null
	#timer: ReturnType<typeof setTimeout> | undefined
	/** When the oldest change waiting was made, or 0. */
	#since = 0
	#tries = 0
	#stopped = false

	constructor(options: SaveLineOptions) {
		this.#o = options
	}
	/** The last failure, until everything is saved. Reactive. */
	get error() {
		return this.#error
	}
	/** A save is under way. */
	get busy() {
		return this.#running !== null
	}
	/** Something changed: it's saved after a quiet moment. */
	changed() {
		if (this.#stopped) return
		const now = Date.now()
		// (A clock set back meanwhile starts the wait again.)
		if (!this.#since || this.#since > now) this.#since = now
		this.#in(Math.max(0, Math.min(this.#o.saveAfter ?? 300, this.#since + LONGEST_WAIT - now)))
	}
	/** Saves what's waiting now. A failure is in `error`, and tried again. */
	now() {
		void this.#run().catch(() => {})
	}
	/** Saves what's waiting, and what changes meanwhile; settles once it's kept, rejects when that fails. */
	async flush(): Promise<void> {
		clearTimeout(this.#timer)
		while (this.#running || this.#o.waiting()) await this.#run()
	}
	/** Says a failure of the owner's (data that couldn't be read), as one of a save. */
	fail(error: unknown) {
		const first = this.#error === null
		this.#error = error
		if (!first) return
		try {
			this.#o.onError?.(error)
		} catch (e) {
			// What says it broke: that must not end the saving.
			console.error(e)
		}
	}
	/** Plans another try: later each time, and as soon as the browser is back online. */
	retry() {
		if (this.#stopped || !this.#o.waiting()) return
		if (typeof window !== 'undefined') window.addEventListener('online', this.#online, { once: true })
		this.#in(Math.min(60_000, 1000 * 2 ** this.#tries++))
	}
	/** Forgets the failure and any save planned. */
	reset() {
		clearTimeout(this.#timer)
		this.#since = this.#tries = 0
		this.#error = null
	}
	/** The save under way, settled either way. */
	async idle() {
		await this.#running?.catch(() => {})
	}
	/** Sends what's waiting once more, then plans nothing further. */
	stop() {
		if (this.#stopped) return
		this.#stopped = true
		clearTimeout(this.#timer)
		if (typeof window !== 'undefined') window.removeEventListener('online', this.#online)
		if (this.#o.waiting()) this.now()
	}

	#online = () => this.now()
	#in(ms: number) {
		clearTimeout(this.#timer)
		if (!this.#stopped) this.#timer = setTimeout(() => this.now(), ms)
	}
	#run(): Promise<void> {
		return (this.#running ??= this.#send().finally(() => {
			this.#running = null
			// Changed while it was on its way: next, after its own quiet moment.
			if (this.#error === null && !this.#stopped && this.#o.waiting()) this.changed()
		}))
	}
	async #send() {
		clearTimeout(this.#timer)
		this.#since = 0
		const slow = setTimeout(() => this.fail(new Error('The save hasn’t been answered yet.')), NO_ANSWER)
		try {
			if (this.#o.waiting()) await this.#o.send()
		} catch (e) {
			this.fail(e)
			this.retry()
			throw e
		} finally {
			clearTimeout(slow)
		}
		this.#tries = 0
		this.#error = null
	}
}
