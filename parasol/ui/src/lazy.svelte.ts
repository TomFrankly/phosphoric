/**
 * Code that loads the first time it's wanted: a layout, the page's editor, the rich text field.
 * `current` is undefined until it has loaded, then the module's value, and reactive, so a
 * component draws `{#if x.current}<x.current … />{/if}` and follows when it arrives. `load()` fetches
 * it once; `preload()` starts it ahead (on a hover, say) and reports a failure rather than throwing.
 * A failed load sets `error` (a placeholder shows LoadFailed with Try again), and the next load
 * fetches it again (a browser no longer keeps a failed module; a stylesheet that failed with it is
 * fetched anew here, as Vite's preload won't ask for it twice). `reload` says when only reloading
 * the page is left: the app was updated and the files it was built with are gone (a 404 after
 * Vite's vite:preloadError). A dropped connection, however often, is only ever tried again, since
 * a reload loses what isn't saved yet. (Safari doesn't name the file that failed, so there it's
 * always Try again.)
 * `whenIdle(...)` preloads once the browser has nothing else to do, so what a person opens next is
 * usually in before they ask for it.
 */
import { untrack } from 'svelte'
import { holdFirstContent } from './first-content'

export type Lazy<T> = {
	/** What it is, for a message ("The row's page"). */
	readonly name: string
	readonly current: T | undefined
	/** The last load's failure, until a load succeeds or another starts. */
	readonly error: unknown
	/** A load is on its way. */
	readonly loading: boolean
	/** A load has failed and none has succeeded since: set while Try again fetches it anew, so a placeholder keeps its place. */
	readonly failed: boolean
	/** Reloading the page is the only way left to get it: its file is gone (a new deploy). */
	readonly reload: boolean
	load: () => Promise<T>
	preload: () => void
}

/** What a failure with `reload` says after "… didn't load." where nothing saves first. `reloadSays()` (reload.ts) knows whether something does. */
export const RELOAD_SAYS = "The app was updated. Reload the page to get it; changes that aren't saved yet will be lost."

export type LazyOptions<M, T> = {
	/** What the code's module gives (its default export, say); the module itself when left out. */
	pick?: (module: M) => T | Promise<T>
	/** A User Timing mark (`parasol:<mark>`) set when it has loaded, so a test or an app can see when it's ready. */
	mark?: string
}

/** The module's address in a failed import's message (Chromium and Firefox name it; Safari doesn't). */
const ADDRESS = /(?:https?|file):\/\/[^\s'"]+/

/** The app was updated while open: a file it was built with is gone, and only a reload brings the new ones. */
let updated = $state(false)
/** Stylesheets that failed to load with their module's code, fetched again when it's tried again. */
const failedSheets = new Set<HTMLLinkElement>()
let watching = false
/** Listens for failed loads, from the first load on (nothing runs as the module loads). */
function watch() {
	if (watching || typeof window === 'undefined') return
	watching = true
	// Vite reports every failed dynamic import this way, a dropped connection as much as a new
	// deploy: the file is asked for again, and only a 404 (it's gone) means the app was updated.
	window.addEventListener('vite:preloadError', (e) => {
		const err = (e as Event & { payload?: unknown }).payload
		const address = err instanceof Error ? ADDRESS.exec(err.message)?.[0] : undefined
		if (address) void fetch(address, { method: 'HEAD', cache: 'no-store' }).then((r) => r.status === 404 && (updated = true), () => {})
	})
	document.addEventListener('error', (e) => e.target instanceof HTMLLinkElement && e.target.rel === 'stylesheet' && failedSheets.add(e.target), true)
}

/** Fetches again each stylesheet that failed, under a fresh address, in place of the failed one. */
function refetchSheets(attempt: number) {
	for (const old of failedSheets) {
		failedSheets.delete(old)
		const link = old.cloneNode() as HTMLLinkElement
		// link-ok: the app's own stylesheet, from a <link> its build wrote, under a new query.
		link.href = fresh(old.href, attempt)
		link.addEventListener('load', () => old.remove(), { once: true })
		old.after(link)
	}
}

/** `address` under a query the browser hasn't seen, so a stylesheet that failed is fetched anew. */
function fresh(address: string, attempt: number): string {
	const url = new URL(address)
	url.searchParams.set('retry', String(attempt))
	return url.href
}

export function lazy<M, T = M>(fetch: () => Promise<M>, name: string, { pick, mark }: LazyOptions<M, T> = {}): Lazy<T> {
	let current = $state.raw<T>()
	let error = $state.raw<unknown>()
	let pending = $state.raw<Promise<T>>()
	let attempts = $state(0)
	const take = (m: M) => (pick ? pick(m) : (m as unknown as T))
	// Untracked: an effect that asks for the code (preload on a state) doesn't rerun as the load goes,
	// which would try a failed load again and again.
	const load = (): Promise<T> => untrack(start)
	function start(): Promise<T> {
		if (current !== undefined) return Promise.resolve(current)
		if (pending) return pending
		watch()
		const failed = error
		const attempt = failed ? ++attempts : 0
		error = undefined
		if (failed) refetchSheets(attempt)
		pending = fetch().then(take).then(
			(v) => {
				current = v
				pending = undefined
				if (mark && typeof performance !== 'undefined') performance.mark(`parasol:${mark}`)
				return v
			},
			(err) => {
				error = err
				pending = undefined
				throw err
			},
		)
		return pending
	}
	return {
		name,
		get current() {
			return current
		},
		get error() {
			return error
		},
		get loading() {
			return !!pending
		},
		get failed() {
			return current === undefined && (!!error || attempts > 0)
		},
		get reload() {
			return !!error && updated
		},
		load,
		preload: () => void load().catch((err) => console.error(`${name} didn't load`, err)),
	}
}

/** The longest an idle preload waits for the browser to be idle before it starts anyway. */
const IDLE_TIMEOUT_MS = 2000
/** Without requestIdleCallback (Safari): how long after the next frame a preload starts. */
const IDLE_FALLBACK_MS = 200

type IdleWindow = Window & { requestIdleCallback?: (run: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }

/**
 * Preloads each of `later` once the browser is idle (after the first paint). Returns a cancel, for an
 * effect's cleanup. Until they're in (or failed), they hold the kit's first content, so what an app
 * loads after it (ui's whenFirstContent: the theme picker) comes after them and doesn't slow them.
 */
export function whenIdle(...later: Lazy<unknown>[]): () => void {
	if (typeof window === 'undefined') return () => {}
	const w = window as IdleWindow
	const release = holdFirstContent()
	const run = (): void => void Promise.allSettled(later.map((l) => l.load().catch((err) => console.error(`${l.name} didn't load`, err)))).then(release)
	if (w.requestIdleCallback) {
		const id = w.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS })
		return () => (w.cancelIdleCallback?.(id), release())
	}
	let timer = 0
	const frame = requestAnimationFrame(() => (timer = window.setTimeout(run, IDLE_FALLBACK_MS)))
	return () => (cancelAnimationFrame(frame), clearTimeout(timer), release())
}
