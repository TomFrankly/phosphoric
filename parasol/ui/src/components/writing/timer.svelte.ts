/**
 * The writing timer, headless.
 * StatusTimer, FloatingTimer and TimerDial draw it; this holds the time.
 *
 *   const timer = createWritingTimer({
 *     storageKey: 'studio:timer',
 *     sounds: { start: startUrl, end: endUrl },
 *     onfinish: (session) => doc.sessions.push(session),
 *   })
 *   timer.start()              // the length set (timer.duration, 25:00 at first)
 *   timer.pause(); timer.resume(); timer.stop()
 *   timer.remaining            // seconds left, for the countdown
 *
 * - It keeps when the timer ends, not a countdown, so it is right after a reload or a sleep: the
 *   time left is always `endsAt − now`. A Mac that sleeps past the end finishes the session on
 *   waking (completed, ended when it ran out), without the chime.
 * - A reload (or closing the tab) in the middle of a session is an interruption. `onReload`
 *   decides what happens on return: `'pause'` (the default) pauses it at what was left when
 *   the page went away and sets `interrupted`, so StatusTimer asks "Pick up where you left off?";
 *   `'continue'` keeps it running as if nothing happened (it ends while you're away if it runs
 *   out); `'stop'` ends it as not completed.
 * - Each session that ends calls `onfinish({ startedAt, endedAt, minutes, seconds, completed })`:
 *   `completed` when it ran to zero, not when stopped. The app stores it (on the document).
 * - Sounds are the app's: `sounds.start` plays on Start, `sounds.end` starts `endLead` seconds
 *   (8) before zero so it lands on the finish, and stops if the session is stopped or
 *   paused. A resume inside those seconds plays it from the matching point. They play only while
 *   `sound` is on (off at first; StatusTimer's Play sounds switch). The kit ships no sounds.
 * - Without `storageKey` nothing is remembered. With it, the length, Play sounds and a session in
 *   progress are kept in localStorage under that key.
 */

/** The timer's range, in minutes (the dial's: 1 to 180). */
export const TIMER_MIN_MINUTES = 1
export const TIMER_MAX_MINUTES = 180
/** The length before one is set: 25 minutes. */
export const TIMER_DEFAULT_MINUTES = 25
/** Seconds before zero that the end sound starts. */
export const TIMER_END_LEAD = 8
/** A finish noticed this long after the end (ms) was slept or reloaded through: no end sound. */
const LATE_MS = 2000

export type TimerState = 'idle' | 'running' | 'paused'

/** One timed session, as the app stores it on the document (a session log). */
export type TimerSession = {
	/** When Start was pressed (ISO). */
	startedAt: string
	/** When it ran out or was stopped (ISO). A session that ran out while the Mac slept ends when it ran out. */
	endedAt: string
	/** The length it was set to, in minutes (25, or 25.5 for 25:30). */
	minutes: number
	/** Seconds actually timed: the length when completed, less when stopped. Pauses don't count. */
	seconds: number
	/** It ran to zero; false when it was stopped. */
	completed: boolean
}

export type TimerSounds = {
	/** Played on Start. */
	start?: string
	/** Played near the end, timed to land on zero. */
	end?: string
	/** Seconds before zero the end sound starts. 8 by default. */
	endLead?: number
}

/** Plays a sound from `at` seconds in; `stop` silences it. The default uses one reused <audio> per URL and ignores playback errors (autoplay rules). */
export type TimerPlayer = (url: string) => { play(at: number): void; stop(): void }

export type TimerOptions = {
	/** localStorage key for the length, Play sounds and a session in progress. Without it nothing is kept. */
	storageKey?: string
	/** The length, in minutes, before one is saved. 25 by default. */
	minutes?: number
	sounds?: TimerSounds
	/** What a reload in the middle of a session does: pause and ask (default), carry on, or stop. */
	onReload?: 'pause' | 'continue' | 'stop'
	/**
	 * A session in progress belongs to the browser tab it started in (kept in sessionStorage): another
	 * tab of the app has its own timer, and isn't asked to pick this one up. The length and Play
	 * sounds are still shared (localStorage). A reload of the tab keeps its session.
	 */
	perTab?: boolean
	/** Every session that ends, completed or stopped. */
	onfinish?: (session: TimerSession) => void
	/** The clock, for tests. Date.now by default. */
	now?: () => number
	/** Plays the sounds, for tests or an app's own audio. */
	player?: TimerPlayer
}

type Saved = {
	duration?: number
	sound?: boolean
	state?: TimerState
	/** Running: when it ends (ms). */
	endsAt?: number
	/** Paused: ms left. */
	left?: number
	/** The session's length (s) and start (ms). */
	planned?: number
	startedAt?: number
	interrupted?: boolean
	/** When the page went away (pagehide), for onReload 'pause'. */
	leftAt?: number
}

const clampSeconds = (s: number) => (Number.isFinite(s) ? Math.max(TIMER_MIN_MINUTES * 60, Math.min(TIMER_MAX_MINUTES * 60, Math.round(s))) : TIMER_DEFAULT_MINUTES * 60)

/** A length in seconds kept within 1 to 180 minutes (whole seconds); 25:00 for anything else. */
export const timerSeconds = clampSeconds

function audioPlayer(): TimerPlayer {
	const cache = new Map<string, HTMLAudioElement>()
	return (url) => {
		const get = () => {
			if (typeof Audio === 'undefined') return null
			let audio = cache.get(url)
			if (!audio) cache.set(url, (audio = new Audio(url)))
			return audio
		}
		return {
			play(at) {
				try {
					const audio = get()
					if (!audio) return
					audio.currentTime = Math.max(0, at)
					void audio.play()?.catch(() => {})
				} catch {
					// Autoplay rules or a missing file: the timer goes on without sound.
				}
			},
			stop() {
				try {
					const audio = cache.get(url)
					if (!audio) return
					audio.pause()
					audio.currentTime = 0
				} catch {
					// Nothing to stop.
				}
			},
		}
	}
}

export class WritingTimer {
	/** Idle, running or paused. */
	state = $state<TimerState>('idle')
	/** The next session's length, in seconds (60 to 10800). */
	duration = $state(TIMER_DEFAULT_MINUTES * 60)
	/** Sounds play (when the app gave any). */
	sound = $state(false)
	/** A session was paused by a reload: ask whether to pick it up (StatusTimer's prompt). Cleared by resume or stop. */
	interrupted = $state(false)
	/** The last session that ended, for a toast or the log. */
	last = $state<TimerSession | null>(null)

	#now = $state(0)
	#endsAt = 0
	#left = 0
	#planned = $state(TIMER_DEFAULT_MINUTES * 60)
	#startedAt = 0
	#tick: ReturnType<typeof setTimeout> | null = null
	#chime: ReturnType<typeof setTimeout> | null = null
	#chiming = false
	#opts: TimerOptions
	#clock: () => number
	#player: TimerPlayer
	#off: (() => void)[] = []

	constructor(opts: TimerOptions = {}) {
		this.#opts = opts
		this.#clock = opts.now ?? (() => Date.now())
		this.#player = opts.player ?? audioPlayer()
		this.#now = this.#clock()
		this.duration = clampSeconds((opts.minutes ?? TIMER_DEFAULT_MINUTES) * 60)
		this.#planned = this.duration
		this.#restore()
		if (typeof window !== 'undefined') {
			// Back (shown, woken, restored from the back-forward cache): catch up and drop `leftAt`.
			// Away (hidden, closing): note when, in case the page doesn't come back.
			const wake = () => {
				this.#refresh()
				if (this.state === 'running') this.#save()
			}
			// (Nothing to note without a session here, and another tab's may be the one saved.)
			const away = () => this.state === 'running' && this.#save(true)
			const shown = () => (document.visibilityState === 'hidden' ? away() : wake())
			document.addEventListener('visibilitychange', shown)
			window.addEventListener('pageshow', wake)
			window.addEventListener('pagehide', away)
			this.#off.push(
				() => document.removeEventListener('visibilitychange', shown),
				() => window.removeEventListener('pageshow', wake),
				() => window.removeEventListener('pagehide', away),
			)
		}
	}

	/** Seconds left (whole, rounded up): the length when idle. */
	get remaining(): number {
		if (this.state === 'running') return Math.max(0, Math.ceil((this.#endsAt - this.#now) / 1000))
		if (this.state === 'paused') return Math.max(0, Math.ceil(this.#left / 1000))
		return this.duration
	}

	/** The running or paused session's length in seconds (the next one's when idle). */
	get planned(): number {
		return this.state === 'idle' ? this.duration : this.#planned
	}

	/** How much of the session has gone, 0 to 1. */
	get progress(): number {
		const p = this.planned
		return p > 0 ? Math.min(1, Math.max(0, (p - this.remaining) / p)) : 0
	}

	/** The app gave a sound to play (StatusTimer shows Play sounds only then). */
	get hasSounds(): boolean {
		return !!(this.#opts.sounds?.start || this.#opts.sounds?.end)
	}

	/** Sets the next session's length (kept within 1 to 180 minutes). */
	setDuration(seconds: number) {
		this.duration = clampSeconds(seconds)
		this.#save(false, true)
	}

	/** Turns the sounds on or off (remembered). */
	setSound(on: boolean) {
		this.sound = on
		if (!on) this.#stopEnd()
		this.#save(false, true)
	}

	/** Starts a session of `seconds` (the set length by default); a paused one resumes instead. */
	start(seconds?: number) {
		if (this.state === 'paused') return this.resume()
		if (this.state === 'running') return
		if (seconds !== undefined) this.duration = clampSeconds(seconds)
		const now = this.#read()
		this.#planned = this.duration
		this.#startedAt = now
		this.#endsAt = now + this.#planned * 1000
		this.state = 'running'
		this.interrupted = false
		const start = this.#opts.sounds?.start
		if (start && this.sound) this.#player(start).play(0)
		this.#schedule()
		this.#save()
	}

	pause() {
		if (this.state !== 'running') return
		const now = this.#read()
		this.#left = Math.max(0, this.#endsAt - now)
		this.state = 'paused'
		this.#clear()
		this.#stopEnd()
		this.#save()
	}

	resume() {
		if (this.state !== 'paused') return
		const now = this.#read()
		this.#endsAt = now + this.#left
		this.state = 'running'
		this.interrupted = false
		this.#schedule()
		this.#save()
	}

	/** Ends the session before zero: it is logged as not completed. */
	stop() {
		if (this.state === 'idle') return
		const now = this.#read()
		const left = this.state === 'running' ? Math.max(0, this.#endsAt - now) : this.#left
		if (left <= 0) return this.#finish(now)
		this.#stopEnd()
		this.#end(now, this.#planned * 1000 - left, false)
	}

	/** Start, pause or resume: what Space does on the timer. */
	toggle() {
		if (this.state === 'running') this.pause()
		else this.start()
	}

	/** Stops its clock and listeners (the session stays saved). */
	destroy() {
		this.#clear()
		for (const off of this.#off) off()
		this.#off = []
	}

	#read() {
		this.#now = this.#clock()
		return this.#now
	}

	#clear() {
		if (this.#tick) clearTimeout(this.#tick)
		if (this.#chime) clearTimeout(this.#chime)
		this.#tick = this.#chime = null
	}

	/** The next tick on the next whole second left, and the end sound at endLead before zero. */
	#schedule() {
		this.#clear()
		if (this.state !== 'running') return
		const left = this.#endsAt - this.#read()
		if (left <= 0) return this.#finish(this.#now)
		this.#tick = setTimeout(() => this.#refresh(), left % 1000 || 1000)
		const end = this.#opts.sounds?.end
		if (!end || this.#chiming) return
		const leadMs = (this.#opts.sounds?.endLead ?? TIMER_END_LEAD) * 1000
		if (left > leadMs) this.#chime = setTimeout(() => this.#playEnd(), left - leadMs)
		else this.#playEnd()
	}

	#playEnd() {
		const end = this.#opts.sounds?.end
		if (!end || !this.sound || this.state !== 'running' || this.#chiming) return
		const left = this.#endsAt - this.#read()
		// A timer that fires after a sleep, at or past zero: the moment has gone.
		if (left <= 0) return
		const lead = this.#opts.sounds?.endLead ?? TIMER_END_LEAD
		this.#chiming = true
		this.#player(end).play(Math.max(0, lead - left / 1000))
	}

	#stopEnd() {
		const end = this.#opts.sounds?.end
		if (this.#chiming && end) this.#player(end).stop()
		this.#chiming = false
	}

	/** Brings the countdown up to date (a tick, the tab shown again, a wake from sleep). */
	#refresh() {
		if (this.state !== 'running') return
		const now = this.#read()
		if (now >= this.#endsAt) this.#finish(now)
		else this.#schedule()
	}

	/** Ran to zero. Noticed late (slept through, reloaded): it ended when it ran out. */
	#finish(now: number) {
		const late = now - this.#endsAt > LATE_MS
		if (late) this.#stopEnd()
		this.#chiming = false
		this.#end(Math.min(now, this.#endsAt), this.#planned * 1000, true)
	}

	#end(endedAt: number, timedMs: number, completed: boolean) {
		this.#clear()
		const session: TimerSession = {
			startedAt: new Date(this.#startedAt).toISOString(),
			endedAt: new Date(endedAt).toISOString(),
			minutes: Math.round((this.#planned / 60) * 100) / 100,
			seconds: Math.max(0, Math.round(timedMs / 1000)),
			completed,
		}
		this.state = 'idle'
		this.interrupted = false
		this.#left = 0
		this.last = session
		this.#save()
		this.#opts.onfinish?.(session)
	}

	/** `setting`: only the length or the sounds changed, so with no session here, one another tab saved stays. */
	#save(leaving = false, setting = false) {
		const key = this.#opts.storageKey
		if (!key) return
		const saved: Saved = { duration: this.duration, sound: this.sound, state: this.state }
		if (this.state !== 'idle') Object.assign(saved, { planned: this.#planned, startedAt: this.#startedAt, interrupted: this.interrupted })
		if (this.state === 'running') saved.endsAt = this.#endsAt
		if (this.state === 'paused') saved.left = this.#left
		if (leaving && this.state === 'running') saved.leftAt = this.#clock()
		try {
			if (setting && this.state === 'idle' && !this.#opts.perTab) {
				const there = JSON.parse(localStorage.getItem(key) ?? 'null') as Saved | null
				if (there?.state === 'running' || there?.state === 'paused') Object.assign(saved, there, { duration: saved.duration, sound: saved.sound })
			}
			if (this.#opts.perTab) {
				sessionStorage.setItem(key, JSON.stringify(saved))
				localStorage.setItem(key, JSON.stringify({ duration: this.duration, sound: this.sound, state: 'idle' } satisfies Saved))
			} else localStorage.setItem(key, JSON.stringify(saved))
		} catch {
			// Private windows, a full quota: the timer works, it just isn't kept.
		}
	}

	#restore() {
		const key = this.#opts.storageKey
		if (!key) return
		let saved: Saved
		try {
			const own = this.#opts.perTab ? sessionStorage.getItem(key) : null
			const raw = own ?? localStorage.getItem(key)
			if (!raw) return
			saved = JSON.parse(raw) as Saved
			if (!saved || typeof saved !== 'object') return
			// A new tab takes the shared length and sounds, never another tab's session.
			if (this.#opts.perTab && own === null) saved = { duration: saved.duration, sound: saved.sound, state: 'idle' }
		} catch {
			return
		}
		if (typeof saved.duration === 'number') this.duration = clampSeconds(saved.duration)
		if (typeof saved.sound === 'boolean') this.sound = saved.sound
		const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
		if (!num(saved.planned) || !num(saved.startedAt)) return
		this.#planned = clampSeconds(saved.planned)
		this.#startedAt = saved.startedAt
		const now = this.#now
		if (saved.state === 'paused' && num(saved.left)) {
			this.state = 'paused'
			this.#left = Math.max(0, Math.min(saved.left, this.#planned * 1000))
			this.interrupted = saved.interrupted === true
			return
		}
		if (saved.state !== 'running' || !num(saved.endsAt)) return
		this.#endsAt = saved.endsAt
		const policy = this.#opts.onReload ?? 'pause'
		// Where the page went away; without pagehide (a crash), now.
		const away = num(saved.leftAt) ? Math.min(saved.leftAt, now) : now
		if (policy === 'continue' || away >= saved.endsAt) {
			this.state = 'running'
			this.#refresh()
			return
		}
		this.#left = saved.endsAt - away
		if (policy === 'stop') {
			this.state = 'paused'
			this.#end(away, this.#planned * 1000 - this.#left, false)
			return
		}
		this.state = 'paused'
		this.interrupted = true
		this.#save()
	}
}

/** A writing timer. One per app; call `destroy()` when the app is done with it. */
export const createWritingTimer = (opts: TimerOptions = {}) => new WritingTimer(opts)

/** "12m 05s", "1h 05m", "45s": a session's time for the log. */
export function sessionDuration(seconds: number): string {
	const s = Math.max(0, Math.round(seconds))
	const h = Math.floor(s / 3600)
	const m = Math.floor((s % 3600) / 60)
	const pad = (n: number) => String(n).padStart(2, '0')
	if (h) return `${h}h ${pad(m)}m`
	if (m) return `${m}m ${pad(s % 60)}s`
	return `${s}s`
}

/** "Mar 3 at 2:15 PM · 12m 05s of 25m": one row of the session log. */
export function sessionText(session: TimerSession, locale?: string): string {
	const at = new Date(session.startedAt)
	const day = at.toLocaleDateString(locale, { month: 'short', day: 'numeric' })
	const time = at.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
	const of = session.minutes >= 60 ? sessionDuration(session.minutes * 60) : `${Math.round(session.minutes)}m`
	return `${day} at ${time} · ${sessionDuration(session.seconds)} of ${of}`
}

/** "1h 05m total · 3 of 4 completed": the session log's summary. "No sessions yet" for none. */
export function sessionsSummary(sessions: readonly TimerSession[]): string {
	if (!sessions.length) return 'No sessions yet'
	const total = sessions.reduce((n, s) => n + s.seconds, 0)
	const done = sessions.filter((s) => s.completed).length
	return `${sessionDuration(total)} total · ${done} of ${sessions.length} completed`
}
