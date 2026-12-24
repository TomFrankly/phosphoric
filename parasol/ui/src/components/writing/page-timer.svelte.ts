/**
 * The writing timer for an app of pages. The timer itself doesn't know which page a
 * session is for, so Start notes the page open then, beside the timer's own saved state, and the
 * session goes on that page's log when it ends: after a reload, or with another page open by then.
 *
 *     const log = localSessionLog('app:writing-sessions')
 *     const timer = createPageTimer({ storageKey: 'app:writing-timer', log, openPage: () => openId, done: (s) => toast(…) })
 *     log.of(id)   // a page's finished sessions, oldest first
 *
 * `log` is anything with `startOn`, `startedOn` and `add`: `localSessionLog` keeps every page's
 * sessions in this browser (each person's own, since a browser is one person's); an app's own log
 * can send them to its API.
 */
import { persisted } from '../../persisted.svelte'
import { WritingTimer, type TimerOptions, type TimerSession } from './timer.svelte'

/** Where a page timer puts its sessions. */
export type SessionLog = {
	/** Notes the page a session is starting on (null: none). */
	startOn(id: string | null): void
	/** The page the session in progress was started on, or null. */
	startedOn(): string | null
	/** A finished session, for its page. */
	add(id: string, session: TimerSession): void
}

export type PageTimerOptions = Omit<TimerOptions, 'onfinish'> & {
	/** Where sessions go. */
	log: SessionLog
	/** The page open now, or null. */
	openPage: () => string | null
	/** Said when a session runs to zero (not when it's stopped). */
	done?: (session: TimerSession) => void
}

/** The kit's timer, noting the open page as a session starts (not on Resume). */
class PageTimer extends WritingTimer {
	#log: SessionLog
	#openPage: () => string | null
	constructor(options: TimerOptions, log: SessionLog, openPage: () => string | null) {
		super(options)
		this.#log = log
		this.#openPage = openPage
	}
	override start(seconds?: number) {
		if (this.state === 'idle') this.#log.startOn(this.#openPage())
		super.start(seconds)
	}
}

/** A writing timer whose sessions each go on the page they were started on. */
export function createPageTimer({ log, openPage, done, ...options }: PageTimerOptions): WritingTimer {
	return new PageTimer(
		{
			...options,
			onfinish: (session) => {
				const id = log.startedOn() ?? openPage()
				log.startOn(null)
				if (id) log.add(id, session)
				if (session.completed) done?.(session)
			},
		},
		log,
		openPage,
	)
}

const isSession = (s: unknown): s is TimerSession => {
	const v = s as TimerSession
	return !!v && typeof v === 'object' && typeof v.startedAt === 'string' && typeof v.endedAt === 'string' && typeof v.minutes === 'number' && typeof v.seconds === 'number' && typeof v.completed === 'boolean'
}

const holds = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** A session log kept in this browser: every page's finished sessions under `key`. */
export type LocalSessionLog = SessionLog & {
	/** A page's finished sessions, oldest first. */
	of(id: string): readonly TimerSession[]
	/** Forgets a page's sessions (when it's deleted). */
	forget(id: string): void
}

export function localSessionLog(key: string): LocalSessionLog {
	const saved = persisted<{ on: string | null; pages: Record<string, TimerSession[]> }>(key, { on: null, pages: {} }, { valid: (v) => holds(v) && (v.pages === undefined || v.pages === null || holds(v.pages)), sync: true })
	return {
		startOn(id) {
			saved.current.on = id
		},
		startedOn() {
			return saved.current.on ?? null
		},
		add(id, session) {
			const list = (saved.current.pages[id] ?? []).filter(isSession)
			saved.current.pages[id] = [...list, session]
		},
		of(id) {
			return (saved.current.pages[id] ?? []).filter(isSession)
		},
		forget(id) {
			delete saved.current.pages[id]
		},
	}
}
