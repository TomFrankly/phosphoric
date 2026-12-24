/**
 * Whether a full-window shell holds the page (DesktopShell `fill="window"`: html and body
 * `overflow: hidden`, rule 95). Bits UI's body scroll lock (a Dialog's `preventScroll`, on by
 * default) then has nothing to stop, but still costs: it measures the page (a full layout, just
 * as the dialog has been added) and restyles <body>, so every element under it is styled again.
 * In a large app that was a third of a dialog's first frame. The kit's dialogs leave it off while
 * the page is held, unless a dialog asks for it (`preventScroll`).
 */
let holds = 0

/** The page is held until the returned release. */
export function holdRoot(): () => void {
	holds++
	let done = false
	return () => {
		if (done) return
		done = true
		holds--
	}
}

/** A dialog's default `preventScroll`: on only while no shell holds the page (its own prop still wins). */
export const dialogScrollLock = (): boolean => holds === 0
