/**
 * How a hidden Sidebar's button gets into the main area: DesktopShell keeps one of these, the
 * Sidebar says what it is doing, and SidebarToggle (in the main area's header) shows while it is
 * hidden and opens it again. `from` is where the sidebar's own button was as it hid, so the
 * header's button slides over from there.
 *
 * It also carries the shell's narrow stack (DesktopShell's `stack`): while `stack` is on, the
 * Sidebar is the full-width home screen, a SidebarItem pushes the main area over it, and
 * SidebarToggle is the page's Back.
 */
import { getContext, setContext } from 'svelte'
import type { SidebarMode } from './sidebar'

const KEY = Symbol('parasol-shell-sidebar')

export class SidebarLink {
	mode = $state<SidebarMode>('open')
	/** Opens the sidebar again; `focus` puts the keyboard on its button. */
	show: (focus: boolean) => void = () => {}
	/** Where the sidebar's button was as the sidebar hid, and whether it had the keyboard. */
	from: { rect: DOMRect; focused: boolean } | null = null
	/** Hidden, it flies out over the page while the pointer is on the window's start edge or the header's button. */
	flyout = $state(false)
	/** Shows the hidden sidebar over the page (true) or lets it go again after a beat (false). */
	peek: (on: boolean) => void = () => {}
	/** The sidebar's shortcut (`Mod+\\`), for the header button's tooltip. */
	keys = $state<string[]>([])

	/** How many Sidebars are in the shell: the stack has a home screen only with one. */
	sidebars = $state(0)
	/** The shell is narrow and stacks its screens: the sidebar is home, the main area a page over it. */
	stack = $state(false)
	/** The page covers home (only means something while `stack`). */
	pushed = $state(false)
	/** Each push is a history entry (a full-window app), so a part that stacks inside the page adds its own. */
	history = $state(false)
	/** The Sidebar's title, for Back's tooltip ("Back to Acme"). */
	home = $state('')
	/** Shows the page over home. */
	push: () => void = () => {}
	/** Goes back to home. */
	back: () => void = () => {}
	/** Home's search field (the shell's `onsearch`), drawn by the Sidebar while stacked. */
	search = $state<{ label: string; run: () => void; keys?: string } | null>(null)
}

/** What a part inside a DesktopShell reads and does with its narrow stack (DesktopShell's `stack`). */
export type ShellStack = {
	/** The shell is narrow and shows one screen at a time: home (the sidebar) or the page. */
	readonly narrow: boolean
	/** The page covers home. */
	readonly pushed: boolean
	/** Each push is a history entry, so the browser's Back goes back a screen: a part that stacks inside the page (MasterDetail) adds its own too. */
	readonly history: boolean
	/** Shows the page over home (an app's New, or a search result that opens a page). */
	push(): void
	/** Back to home. */
	back(): void
}

/** The DesktopShell's stack, from a part inside it; outside a shell it is never narrow and does nothing. */
export function shellStack(): ShellStack {
	const link = sidebarLink()
	return {
		get narrow() {
			return !!link?.stack
		},
		get pushed() {
			return !!link?.stack && link.pushed
		},
		get history() {
			return !!link?.history
		},
		push: () => link?.push(),
		back: () => link?.back(),
	}
}

export function provideSidebarLink(): SidebarLink {
	const link = new SidebarLink()
	setContext(KEY, link)
	return link
}

/** The shell's link, or undefined outside a DesktopShell. */
export const sidebarLink = (): SidebarLink | undefined => getContext<SidebarLink | undefined>(KEY)
