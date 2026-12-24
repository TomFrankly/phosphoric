/// <reference path="./flourish/globals.d.ts" />
/**
 * The page's side of `parasol({ offline: true })` (`@parasolui/ui/offline`): starts the service worker that keeps a copy
 * of the app's files (../offline-worker.mjs), says when a new version is ready, and offers the browser's own install.
 *
 *   onMount(() => offline.start({ toaster, beforeReload: () => tasks.flush() }))   // `tasks`: persistSource's
 *
 * - The copy is saved after the first content has drawn, so it doesn't share the network with what the first visit waits on.
 * - `updateReady`: a new version is saved and waits. With a `toaster`, a toast says so, with Reload. `update()`
 *   waits for `beforeReload`, then loads the new version in this tab. Another tab is never reloaded: it goes on with the
 *   version it opened on, and its own Reload saves its own work first.
 * - New versions are looked for when the window comes back and every hour.
 * - `installable` and `install()`: Chrome's and Edge's install dialog. Safari and Firefox have no such event, so it stays
 *   false there.
 * - On the dev server, and in a build without the setting, only `installable` and `install()` do anything.
 */
import { untrack } from 'svelte'
import type { ToastAction, Toaster, ToastInput } from './components/toast/toast-store.svelte'
import { whenFirstContent } from './first-content'
import { beforeReload, saveForReload } from './reload'

/** The update toast's id: a later version updates it in place. */
export const UPDATE_TOAST = 'parasol-update-ready'

/** How often an open app looks for a new version (ms). */
const CHECK_EVERY = 60 * 60_000
/** Coming back fires `focus` and `visibilitychange`, and moving between windows fires many: one look a minute is enough. */
const CHECK_GAP = 60_000

export type OfflineStartOptions = {
	/** Where "A new version is ready" shows, with Reload. Without it, show `offline.updateReady` your own way. */
	toaster?: Pick<Toaster, 'show'>
	/** Saves what isn't saved yet. Every Reload the kit offers waits for it, and doesn't happen if it throws or rejects. */
	beforeReload?: () => unknown
}

/** Chrome's install event (not in TypeScript's DOM types). */
type InstallPrompt = Event & { prompt(): Promise<unknown>; userChoice: Promise<unknown> }

/** The toast that says a new version is ready. `offline.start({ toaster })` shows it. */
export function updateToast(onReload: () => void): ToastInput & { action: ToastAction } {
	return { id: UPDATE_TOAST, status: 'info', title: 'A new version is ready', description: undefined, duration: Infinity, action: { label: 'Reload', onClick: onReload, keepOpen: true } }
}

export class Offline {
	/** A new version is ready: `update()` loads it. */
	updateReady = $state(false)
	/** The browser offers to install the app: `install()` asks. */
	installable = $state(false)

	#prompt: InstallPrompt | null = null
	#reg: ServiceWorkerRegistration | null = null
	#options: OfflineStartOptions = {}
	#started = false
	#checkedAt = 0
	#updating = false
	#saves: boolean
	#reload: () => void

	/** An app uses `offline`. A test makes its own, saying whether the build has an sw.js and what reloading does. */
	constructor({ saves = typeof __PARASOL_OFFLINE__ !== 'undefined' && __PARASOL_OFFLINE__ === true, reload = () => location.reload() } = {}) {
		this.#saves = saves
		this.#reload = reload
	}

	/** Call once, when the app has mounted. Returns a stop, for onMount's cleanup. */
	start(options: OfflineStartOptions = {}): () => void {
		return untrack(() => this.#start(options))
	}

	#start(options: OfflineStartOptions): () => void {
		if (this.#started || typeof window === 'undefined') return () => {}
		this.#started = true
		this.#options = options
		const end = new AbortController()
		const { signal } = end
		if (options.beforeReload) signal.addEventListener('abort', beforeReload(options.beforeReload))
		const listen = (target: EventTarget, type: string, run: (e: Event) => void) => target.addEventListener(type, run, { signal })
		listen(window, 'beforeinstallprompt', (e) => {
			// Chrome's own bar stays away: the app's Install button asks.
			e.preventDefault()
			this.#prompt = e as InstallPrompt
			this.installable = true
		})
		listen(window, 'appinstalled', () => {
			this.#prompt = null
			this.installable = false
		})
		if (this.#saves && 'serviceWorker' in navigator) {
			const cancel = whenFirstContent(() => void this.#register(listen, signal))
			signal.addEventListener('abort', cancel)
		}
		return () => {
			end.abort()
			this.#started = false
		}
	}

	async #register(listen: (target: EventTarget, type: string, run: (e: Event) => void) => void, signal: AbortSignal) {
		const { serviceWorker } = navigator
		// Beside index.html, so the copy covers the app's base path and nothing above it.
		const url = new URL('sw.js', new URL(import.meta.env.BASE_URL, document.baseURI)).href
		let controlled = !!serviceWorker.controller
		let reg: ServiceWorkerRegistration
		try {
			reg = await serviceWorker.register(url)
		} catch (error) {
			console.warn('No offline copy: the service worker didn’t start.', error)
			return
		}
		if (signal.aborted) return
		this.#reg = reg
		this.#checkedAt = Date.now()

		const installed = () => {
			// With none active this is the first visit's copy: there's nothing to update from.
			if (reg.waiting && reg.active) this.#ready()
		}
		const watch = (worker: ServiceWorker | null) => worker && listen(worker, 'statechange', installed)
		installed()
		watch(reg.installing)
		listen(reg, 'updatefound', () => watch(reg.installing))
		// Another tab took the new version. This one still runs the old, so it says so rather than reloading over what's in it.
		listen(serviceWorker, 'controllerchange', () => {
			if (controlled && !this.#updating && !this.updateReady) this.#ready()
			controlled = true
		})

		const check = () => {
			if (document.visibilityState !== 'visible' || Date.now() - this.#checkedAt < CHECK_GAP) return
			this.#checkedAt = Date.now()
			reg.update().catch(() => this.#leaveIfRemoved(reg, url))
		}
		const timer = setInterval(check, CHECK_EVERY)
		signal.addEventListener('abort', () => clearInterval(timer))
		listen(document, 'visibilitychange', check)
		listen(window, 'focus', check)
	}

	/**
	 * The worker's file couldn't be read. When the server answers without one (a 404, or its page for any address), a
	 * later build left the setting out, so this copy would never change again: the browser forgets the worker, and the
	 * next load comes from the network. With no answer (no network, a server error, a sign-in page) nothing changes.
	 */
	async #leaveIfRemoved(reg: ServiceWorkerRegistration, url: string) {
		const res = await fetch(url, { cache: 'no-store' }).catch((): null => null)
		if (!res || res.redirected) return
		const gone = res.status === 404 || res.status === 410 || (res.ok && /^text\/html/.test(res.headers.get('content-type') ?? ''))
		if (gone && (await reg.unregister())) this.#ready()
	}

	#ready() {
		this.updateReady = true
		this.#options.toaster?.show(updateToast(() => void this.update()))
	}

	/** Waits for `beforeReload`, then loads the new version. If saving fails it stays, and the toast says so. */
	async update(): Promise<void> {
		if (this.#updating) return
		this.#updating = true
		// The new version first, so nothing typed while it takes over is left out of the save. Until the reload this
		// tab goes on with its own version's files.
		const next = this.#reg?.waiting
		if (next)
			await new Promise<void>((done) => {
				// `activating`, or `redundant` when a newer version replaced it meanwhile.
				next.addEventListener('statechange', () => done(), { once: true })
				next.postMessage('skip-waiting')
			})
		try {
			await saveForReload()
		} catch (error) {
			this.#updating = false
			console.error('Not reloaded: beforeReload failed.', error)
			const { action, ...toast } = updateToast(() => void this.update())
			this.#options.toaster?.show({ ...toast, status: 'error', title: 'Couldn’t save your changes', description: 'The new version loads once they’re saved.', action: { ...action, label: 'Retry' } })
			return
		}
		this.#reload()
	}

	/** Opens the browser's install dialog. */
	async install(): Promise<void> {
		const prompt = this.#prompt
		if (!prompt) return
		// The event can ask once; the browser sends another if the app can still be installed.
		this.#prompt = null
		this.installable = false
		await prompt.prompt()
	}
}

/** The app's one: `offline.start({ toaster })`. */
export const offline = new Offline()
