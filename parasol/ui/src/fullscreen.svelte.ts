/**
 * Full Screen, the browser's real one (the Fullscreen API), as a Full Screen command has
 * it: the whole window fills the screen, and the command reads "Exit Full Screen" while it does.
 *
 *   import { fullscreen } from '@parasolui/ui/viewport'
 *   fullscreen.on            // reactive: true while the document is full screen
 *   await fullscreen.toggle()
 *
 * - `on` follows the browser, not the last call: leaving with Esc (or the browser's own control)
 *   turns it off too, through `fullscreenchange`. The listener is added once, on first use.
 * - Safari's prefixed API (`webkitRequestFullscreen`, `webkitfullscreenchange`) is used where the
 *   standard one is missing.
 * - `supported` is false where the page can't go full screen (an iframe without `allowfullscreen`,
 *   iPhone Safari): an app greys its command out then.
 * - A refused request (no user gesture, a policy) is swallowed: nothing changes and `on` stays
 *   false. `enter()`/`exit()`/`toggle()` resolve to whether it is full screen afterwards.
 *
 * `fullscreenLabel(on)` is the menu wording: "Full Screen", or "Exit Full Screen" while on (as
 * macOS has it). Unit tested in fullscreen.svelte.test.ts.
 */

type FsDocument = Document & {
	webkitFullscreenElement?: Element | null
	webkitExitFullscreen?: () => Promise<void> | void
	webkitFullscreenEnabled?: boolean
}
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }

const doc = (): FsDocument | null => (typeof document === 'undefined' ? null : (document as FsDocument))

/** The element full screen now, if any (either API). */
export function fullscreenElement(d: FsDocument | null = doc()): Element | null {
	return d ? (d.fullscreenElement ?? d.webkitFullscreenElement ?? null) : null
}

let on = $state(!!fullscreenElement())
let listening = false

/** Adds the listeners. `on` is read in templates, so this never writes state itself (Svelte forbids that there): a change before now is caught up a microtask later. */
function listen() {
	const d = doc()
	if (listening || !d) return
	listening = true
	const sync = () => (on = !!fullscreenElement(d))
	d.addEventListener('fullscreenchange', sync)
	d.addEventListener('webkitfullscreenchange', sync)
	queueMicrotask(sync)
}

export const fullscreen = {
	/** The document is full screen now (kept in step with the browser). */
	get on(): boolean {
		listen()
		return on
	},
	/** The page can go full screen here. */
	get supported(): boolean {
		const d = doc()
		if (!d) return false
		const el = d.documentElement as FsElement
		const can = d.fullscreenEnabled ?? d.webkitFullscreenEnabled
		return !!(el.requestFullscreen || el.webkitRequestFullscreen) && can !== false
	},
	/** Fills the screen with `el` (the whole page by default). */
	async enter(el?: HTMLElement): Promise<boolean> {
		listen()
		const d = doc()
		if (!d) return false
		if (fullscreenElement(d)) return true
		const target = (el ?? d.documentElement) as FsElement
		const request = target.requestFullscreen ?? target.webkitRequestFullscreen
		if (!request) return false
		try {
			await request.call(target)
		} catch {
			// Refused (no user gesture, a policy): stays as it was.
		}
		on = !!fullscreenElement(d)
		return on
	},
	/** Leaves full screen. */
	async exit(): Promise<boolean> {
		listen()
		const d = doc()
		if (!d || !fullscreenElement(d)) return false
		const leave = d.exitFullscreen ?? d.webkitExitFullscreen
		try {
			await leave?.call(d)
		} catch {
			// Already gone.
		}
		on = !!fullscreenElement(d)
		return on
	},
	/** Enters or leaves, whichever it isn't. */
	toggle(el?: HTMLElement): Promise<boolean> {
		return fullscreenElement() ? this.exit() : this.enter(el)
	},
}

/** The command's name now: "Full Screen", or "Exit Full Screen" while it is. */
export const fullscreenLabel = (isOn: boolean) => (isOn ? 'Exit Full Screen' : 'Full Screen')
