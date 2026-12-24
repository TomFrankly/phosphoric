/**
 * The on-screen keyboard's height, where the page is told it rather than shown it: a native shell
 * (a web view in an iOS or Android app) whose keyboard covers the page without shrinking the visual
 * viewport. The shell reports the height from its own keyboard events (`setKeyboardInset(px)` as
 * the keyboard rises, `setKeyboardInset(0)` as it goes down). In a browser nothing calls it and it
 * stays 0; the visual viewport already says where the keyboard is there.
 *
 * While it is above 0 the document root carries `--parasol-keyboard-inset` (in px), so CSS can keep
 * clear of the keyboard: the kit's dialogs end where it starts, and an app can end its
 * DesktopShell there with `--parasol-shell-bottom: var(--parasol-keyboard-inset, 0px)`. The
 * editor's bars and menus read it through `keyboardInset.current`.
 */
class KeyboardInset {
	/** The keyboard's height in px, 0 while it is down or where no shell reports it. */
	current = $state(0)
}

export const keyboardInset = new KeyboardInset()

/** For a native shell: the height in px of the keyboard covering the page, 0 when it is down. */
export function setKeyboardInset(px: number) {
	const next = Number.isFinite(px) ? Math.max(0, Math.round(px)) : 0
	keyboardInset.current = next
	if (typeof document === 'undefined') return
	const root = document.documentElement
	if (next > 0) root.style.setProperty('--parasol-keyboard-inset', `${next}px`)
	else root.style.removeProperty('--parasol-keyboard-inset')
}
