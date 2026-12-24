/**
 * An app's log: `log.info('sync', 'Connected', { cursor })`, kept in memory for a dev tool to show.
 *
 *   import { log } from '@parasolui/ui/log'
 *   log.debug('sync', `Message ${msg.type}`, { seq })   // category, message, data
 *   log.error('upload', 'Upload failed', () => ({ name, status }))  // data built only when kept
 *
 * - **Off until an app turns it on** (`log.enable()`), which an app does in dev builds only. Off,
 *   a call is one property read and returns: nothing is built, kept or printed, so a production
 *   build pays nothing for the calls it keeps. `data` may be a function, called only when the
 *   event is kept.
 * - **Levels and categories switch on and off** (`configure({ levels, off })`): a call for a level
 *   or a category that is off is one Set lookup. Categories are open strings; every category
 *   called is listed (`categories`) so a tool can offer it even while it is off.
 * - **A ring buffer** of the last `size` events (500 unless set). Old ones drop off the front.
 * - **Redacted as kept**: values under a secret-looking key (token, password, cookie, …) and
 *   secret-looking strings (bearer tokens, JWTs, `token=` in an address) become `[redacted]`, and
 *   page text (keys such as `text`, `markdown`, `body`, `doc`) becomes `[text, N characters]`
 *   unless `redactText` is off. Data is copied when kept, so a later change to it doesn't show.
 * - **Console mirroring** (`console: true`) prints each kept event too. Off by default.
 * - `enable({ storageKey })` remembers the settings in localStorage, and takes a change another
 *   window made to them (the `storage` event).
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error']

export type LogEvent = {
	/** Increases by one per kept event (unique within a logger). */
	id: number
	/** Date.now() when kept. */
	time: number
	level: LogLevel
	category: string
	message: string
	/** The data, copied and redacted (plain JSON-like values). */
	data?: unknown
}

export type LogSettings = {
	/** Which levels are kept. */
	levels: Record<LogLevel, boolean>
	/** Categories switched off. */
	off: string[]
	/** How many events the ring buffer keeps. */
	size: number
	/** Also print each kept event to the console. */
	console: boolean
	/** Replace page text in data with its length. */
	redactText: boolean
}

export const DEFAULT_LOG_SETTINGS: LogSettings = {
	levels: { debug: true, info: true, warn: true, error: true },
	off: [],
	size: 500,
	console: false,
	redactText: true,
}

export const MIN_LOG_SIZE = 50
export const MAX_LOG_SIZE = 20_000

type Data = unknown | (() => unknown)

const SECRET_KEY = /pass(word|wd)?$|secret|token|cookie|authori[sz]ation|credential|api[-_]?key|private[-_]?key|session[-_]?(id|key)?$|signature|^auth$|^sig$|bearer/i
const TEXT_KEY = /^(text|markdown|md|body|doc|html|content|prose|words?|plain|ydoc|update)$/i
const JWT = /\beyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{6,}/g
const BEARER = /\b(Bearer|Basic|Token)\s+[\w.~+/=-]{8,}/gi
const QUERY_SECRET = /([?&#;](?:access_token|refresh_token|id_token|token|key|api_key|apikey|secret|sig|signature|auth|password|session)=)[^&#\s"']+/gi
const SET_COOKIE = /((?:^|\b)(?:cookie|set-cookie):\s*)[^\n]+/gi

/** `"password":"…"` in a string of JSON (a request's body), its quotes escaped or not. */
const JSON_SECRET = /((?:\\?["'])[\w-]{0,40}(?:pass(?:word|wd)?|secret|token|cookie|authori[sz]ation|credentials?|api[-_]?key|private[-_]?key|session[-_]?(?:id|key)|signature)(?:\\?["'])\s{0,4}:\s{0,4}(?:\\?["']))[^"'\\]+/gi
/** `https://name:password@host`. */
const URL_LOGIN = /(\b[a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/?#@"']{1,500}@/gi

const MAX_DEPTH = 6
const MAX_ITEMS = 100
const MAX_STRING = 2000

/** A string with secret-looking parts replaced (bearer tokens, JWTs, `token=` in an address, cookie headers). */
export function redactString(s: string): string {
	if (s.length < 12) return s
	return s.replace(JWT, '[redacted]').replace(BEARER, '$1 [redacted]').replace(JSON_SECRET, '$1[redacted]').replace(URL_LOGIN, '$1[redacted]@').replace(QUERY_SECRET, '$1[redacted]').replace(SET_COOKIE, '$1[redacted]')
}

/**
 * A string cut to MAX_STRING, redacted first: cut first, half a token no longer looks like one. A
 * huge string is redacted a little past the cut, where a token begun before it ends.
 */
function shortened(s: string): string {
	if (s.length <= MAX_STRING) return redactString(s)
	return `${redactString(s.slice(0, MAX_STRING * 5)).slice(0, MAX_STRING)}… [${s.length} characters]`
}

/**
 * A copy of `value` safe to show: plain values only (Maps and Sets as arrays, an Error as its name,
 * message and stack, a function as `[function]`), secrets redacted, page text replaced with its
 * length unless `text` is false, cut at a depth, a length and a number of items.
 */
export function redact(value: unknown, opts: { text?: boolean } = {}): unknown {
	const text = opts.text ?? true
	const seen = new WeakSet<object>()
	const walk = (v: unknown, depth: number): unknown => {
		if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'number') return v
		if (typeof v === 'string') return shortened(v)
		if (typeof v === 'bigint') return `${v}n`
		if (typeof v === 'function') return '[function]'
		if (typeof v === 'symbol') return v.toString()
		if (typeof v !== 'object') return String(v)
		if (seen.has(v)) return '[circular]'
		if (depth >= MAX_DEPTH) return Array.isArray(v) ? `[${v.length} items]` : '[object]'
		seen.add(v)
		try {
			if (v instanceof Error) return { name: v.name, message: redactString(v.message), ...(v.stack ? { stack: redactString(v.stack) } : {}) }
			if (v instanceof Date) return Number.isNaN(v.getTime()) ? 'Invalid Date' : v.toISOString()
			if (typeof ArrayBuffer !== 'undefined' && (v instanceof ArrayBuffer || ArrayBuffer.isView(v))) return `[${(v as ArrayBuffer).byteLength} bytes]`
			if (v instanceof Map) return walk(Object.fromEntries([...v].slice(0, MAX_ITEMS).map(([k, x]) => [String(k), x])), depth)
			if (v instanceof Set) return walk([...v], depth)
			if (Array.isArray(v)) {
				const out = v.slice(0, MAX_ITEMS).map((x) => walk(x, depth + 1))
				if (v.length > MAX_ITEMS) out.push(`… ${v.length - MAX_ITEMS} more`)
				return out
			}
			const out: Record<string, unknown> = {}
			let n = 0
			for (const k of Object.keys(v)) {
				if (++n > MAX_ITEMS) {
					out['…'] = `${Object.keys(v).length - MAX_ITEMS} more`
					break
				}
				const x = (v as Record<string, unknown>)[k]
				if (SECRET_KEY.test(k) && x !== null && x !== undefined && x !== '') out[k] = '[redacted]'
				else if (text && TEXT_KEY.test(k) && x !== null && x !== undefined && typeof x !== 'number' && typeof x !== 'boolean') out[k] = typeof x === 'string' ? `[text, ${x.length} characters]` : '[document]'
				else out[k] = walk(x, depth + 1)
			}
			return out
		} finally {
			seen.delete(v)
		}
	}
	return walk(value, 0)
}

const clampSize = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(MAX_LOG_SIZE, Math.max(MIN_LOG_SIZE, Math.round(n))) : DEFAULT_LOG_SETTINGS.size)

/** Settings read from storage or another window, made whole and valid. */
export function cleanLogSettings(v: unknown): LogSettings {
	const s = (v && typeof v === 'object' ? v : {}) as Partial<LogSettings>
	const levels = { ...DEFAULT_LOG_SETTINGS.levels }
	if (s.levels && typeof s.levels === 'object') for (const l of LOG_LEVELS) if (typeof s.levels[l] === 'boolean') levels[l] = s.levels[l]
	return {
		levels,
		off: Array.isArray(s.off) ? [...new Set(s.off.filter((c): c is string => typeof c === 'string'))] : [],
		size: clampSize(s.size),
		console: typeof s.console === 'boolean' ? s.console : DEFAULT_LOG_SETTINGS.console,
		redactText: typeof s.redactText === 'boolean' ? s.redactText : DEFAULT_LOG_SETTINGS.redactText,
	}
}

export class Logger {
	/** Whether anything is kept at all. False until `enable()`. */
	enabled = false
	#settings: LogSettings = cleanLogSettings(DEFAULT_LOG_SETTINGS)
	#levels = new Set<LogLevel>(LOG_LEVELS)
	#off = new Set<string>()
	#buf: (LogEvent | undefined)[] = []
	#start = 0
	#count = 0
	#nextId = 1
	#seen = new Set<string>()
	#listeners = new Set<(e: LogEvent) => void>()
	#configListeners = new Set<(s: LogSettings) => void>()
	#storageKey: string | null = null
	#onStorage: ((e: StorageEvent) => void) | null = null

	constructor(settings?: Partial<LogSettings>) {
		if (settings) this.#apply(cleanLogSettings({ ...DEFAULT_LOG_SETTINGS, ...settings }))
		this.#buf = new Array(this.#settings.size)
	}

	/**
	 * Turns keeping on. With `storageKey`, the settings come from localStorage (and go back there on
	 * each change), and a change another window makes there is taken.
	 */
	enable(opts: { storageKey?: string; settings?: Partial<LogSettings> } = {}) {
		this.enabled = true
		if (opts.settings) this.configure(opts.settings)
		if (opts.storageKey && typeof localStorage !== 'undefined') {
			this.#storageKey = opts.storageKey
			try {
				const raw = localStorage.getItem(opts.storageKey)
				if (raw) this.#apply(cleanLogSettings(JSON.parse(raw)))
			} catch {
				// Unreadable: the defaults.
			}
			if (!this.#onStorage && typeof addEventListener === 'function') {
				this.#onStorage = (e) => {
					if (e.key !== this.#storageKey || !e.newValue) return
					try {
						this.#apply(cleanLogSettings(JSON.parse(e.newValue)))
					} catch {
						// Ignored.
					}
				}
				addEventListener('storage', this.#onStorage)
			}
		}
		return this
	}

	/** Turns keeping off (what is kept stays until `clear()`). */
	disable() {
		this.enabled = false
		if (this.#onStorage) removeEventListener('storage', this.#onStorage)
		this.#onStorage = null
	}

	/** Whether a call with this level and category would be kept (to skip building something costly). */
	on(level: LogLevel, category: string): boolean {
		return this.enabled && this.#levels.has(level) && !this.#off.has(category)
	}

	debug(category: string, message: string, data?: Data) {
		if (this.enabled) this.#write('debug', category, message, data)
	}
	info(category: string, message: string, data?: Data) {
		if (this.enabled) this.#write('info', category, message, data)
	}
	warn(category: string, message: string, data?: Data) {
		if (this.enabled) this.#write('warn', category, message, data)
	}
	error(category: string, message: string, data?: Data) {
		if (this.enabled) this.#write('error', category, message, data)
	}

	#write(level: LogLevel, category: string, message: string, data: Data) {
		if (!this.#seen.has(category)) this.#seen.add(category)
		if (!this.#levels.has(level) || this.#off.has(category)) return
		let d: unknown
		try {
			d = typeof data === 'function' ? (data as () => unknown)() : data
			d = d === undefined ? undefined : redact(d, { text: this.#settings.redactText })
		} catch (e) {
			d = { error: `Couldn’t read the data: ${(e as Error)?.message ?? e}` }
		}
		const e: LogEvent = { id: this.#nextId++, time: Date.now(), level, category, message: redactString(String(message)), ...(d === undefined ? {} : { data: d }) }
		const size = this.#buf.length
		if (this.#count < size) {
			this.#buf[(this.#start + this.#count) % size] = e
			this.#count++
		} else {
			this.#buf[this.#start] = e
			this.#start = (this.#start + 1) % size
		}
		if (this.#settings.console) {
			const fn = level === 'debug' ? console.debug : level === 'info' ? console.info : level === 'warn' ? console.warn : console.error
			fn.call(console, `[${category}] ${e.message}`, ...(d === undefined ? [] : [d]))
		}
		for (const l of this.#listeners) {
			try {
				l(e)
			} catch {
				// A listener never breaks the caller.
			}
		}
	}

	/** The kept events, oldest first. */
	snapshot(): LogEvent[] {
		const out: LogEvent[] = []
		const size = this.#buf.length
		for (let i = 0; i < this.#count; i++) out.push(this.#buf[(this.#start + i) % size]!)
		return out
	}

	/** How many events are kept now. */
	get count() {
		return this.#count
	}

	/** Every category called so far (on or off), sorted. */
	get categories(): string[] {
		return [...this.#seen].sort()
	}

	clear() {
		this.#buf = new Array(this.#buf.length)
		this.#start = 0
		this.#count = 0
	}

	get settings(): LogSettings {
		return structuredCloneish(this.#settings)
	}

	/** Changes the settings (and remembers them, with `enable({ storageKey })`). */
	configure(patch: Partial<LogSettings>) {
		const next = cleanLogSettings({ ...this.#settings, ...patch, levels: { ...this.#settings.levels, ...patch.levels } })
		this.#apply(next)
		if (this.#storageKey) {
			try {
				localStorage.setItem(this.#storageKey, JSON.stringify(next))
			} catch {
				// Remembering is a convenience.
			}
		}
		return this.settings
	}

	#apply(s: LogSettings) {
		this.#settings = s
		this.#levels = new Set(LOG_LEVELS.filter((l) => s.levels[l]))
		this.#off = new Set(s.off)
		for (const c of s.off) this.#seen.add(c)
		if (s.size !== this.#buf.length) this.#resize(s.size)
		for (const l of this.#configListeners) l(this.settings)
	}

	#resize(size: number) {
		const kept = this.snapshot().slice(-size)
		this.#buf = new Array(size)
		for (let i = 0; i < kept.length; i++) this.#buf[i] = kept[i]
		this.#start = 0
		this.#count = kept.length
	}

	/** Calls `fn` with each event as it is kept. Returns the unsubscribe. */
	subscribe(fn: (e: LogEvent) => void): () => void {
		this.#listeners.add(fn)
		return () => void this.#listeners.delete(fn)
	}

	/** Calls `fn` with the settings after each change. Returns the unsubscribe. */
	onSettings(fn: (s: LogSettings) => void): () => void {
		this.#configListeners.add(fn)
		return () => void this.#configListeners.delete(fn)
	}
}

const structuredCloneish = (s: LogSettings): LogSettings => ({ ...s, levels: { ...s.levels }, off: [...s.off] })

/** The app's one log. Off until the app calls `log.enable()` (in dev builds). */
export const log = new Logger()
