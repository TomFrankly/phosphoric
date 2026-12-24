/**
 * Focus mode for the window (writingModes.focus): the sidebar
 * hides while it's on and comes back as it was after (unless it was opened or folded meanwhile:
 * that choice stands), and with writingSetting.focus.fullscreen the window fills the screen too,
 * a moment after (FULLSCREEN_DELAY). Leaving full screen (Esc, the browser's own) leaves Focus
 * mode. The page does the rest (PageShell `focus`: the bar and the table of contents).
 *
 * Call it once, while a component is made (it sets up effects), with the app's sidebar:
 *
 *     focusWindow({ sidebar: { get: () => mode, set: (m) => (mode = m) }, onchange: (on) => look.hold(on ? { layout: 'flush' } : null) })
 *
 * `onchange` runs as Focus mode starts and ends, for whatever else the app puts away (an app can
 * show its layout Flush, so a card look leaves no frame round the page).
 */
import { untrack } from 'svelte'
import type { SidebarMode } from '../../desktop/sidebar'
import { writingModes, writingSetting } from './setting.svelte'

/**
 * Full screen comes this long after Focus mode starts (340 ms), once the bar has slid
 * away and the sidebar folded, so the window doesn't jump twice at once. The browser
 * still counts the key or click that turned Focus on as the gesture full screen needs.
 */
export const FULLSCREEN_DELAY = 340

/** What Focus hides the sidebar to. */
const FOCUS_FOLD: SidebarMode = 'hidden'

/**
 * The sidebar after Focus mode: what it was before, unless it was opened or folded while Focus
 * was on, in which case that choice stands. Focus gives back only what it hid.
 */
export function sidebarAfterFocus(was: SidebarMode, now: SidebarMode): SidebarMode {
	return now === FOCUS_FOLD ? was : now
}

export type FocusWindowOptions = {
	/** The app's sidebar: hidden while Focus mode is on. */
	sidebar?: { get(): SidebarMode; set(mode: SidebarMode): void }
	/** Focus mode started (true) or ended (false). */
	onchange?: (on: boolean) => void
}

export function focusWindow({ sidebar, onchange }: FocusWindowOptions = {}): void {
	let sidebarWas: SidebarMode | null = null
	let on = false
	let wentFull = false
	let fullTimer: ReturnType<typeof setTimeout> | undefined
	$effect(() => {
		const now = writingModes.focus
		untrack(() => turn(now))
	})
	function turn(now: boolean) {
		if (now && !on) {
			on = true
			if (sidebar) {
				sidebarWas = sidebar.get()
				sidebar.set(FOCUS_FOLD)
			}
			onchange?.(true)
			if (writingSetting.focus.fullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) {
				clearTimeout(fullTimer)
				fullTimer = setTimeout(() => {
					if (!writingModes.focus || document.fullscreenElement) return
					document.documentElement.requestFullscreen().then(
						() => (wentFull = true),
						() => {},
					)
				}, FULLSCREEN_DELAY)
			}
		} else if (!now && on) {
			on = false
			if (sidebar && sidebarWas !== null) sidebar.set(sidebarAfterFocus(sidebarWas, sidebar.get()))
			sidebarWas = null
			clearTimeout(fullTimer)
			onchange?.(false)
			if (wentFull && document.fullscreenElement) void document.exitFullscreen().catch(() => {})
			wentFull = false
		}
	}
	$effect(() => {
		const left = () => {
			if (wentFull && !document.fullscreenElement) {
				wentFull = false
				writingModes.focus = false
			}
		}
		document.addEventListener('fullscreenchange', left)
		return () => {
			document.removeEventListener('fullscreenchange', left)
			clearTimeout(fullTimer)
		}
	})
}
