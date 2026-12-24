/**
 * The moments a page may be going away for good, when typing not yet handed back must be saved:
 * `pagehide` (a reload, the tab closed, the page into the back-forward cache),
 * `beforeunload`, and the tab hidden (`visibilitychange`; on a phone the browser may end a hidden
 * tab without another event). PageEditor saves there and ends the typing step, so what's typed
 * after coming back is a step of its own.
 *
 * `leave` is told which: `'closing'` for pagehide and beforeunload, when only a request the
 * browser finishes after the page is gone (fetch with keepalive) can still save; `'hidden'` for a
 * hidden tab, which is often only another tab in front (⌘T, a preview opened): the page is still
 * there, so an app's ordinary save works and keeps its own bookkeeping (a document's revision).
 *
 * `first` is called before every one without it, whenever it was added: what holds typing
 * (PageEditor) hands it back before what saves it (keepUnsaved, an app's own `onPageLeave`) looks
 * for it. A window calls its listeners in the order they were added, capturing or not, so the kit
 * keeps one list a window, and `askBeforeLeaving` is answered last, once everything was handed back.
 */
export type PageLeaveReason = 'hidden' | 'closing'

type Leave = (reason: PageLeaveReason) => void
type Heard = { first: Set<Leave>; then: Set<Leave>; asks: Set<() => boolean>; stop: () => void }
const windows = new WeakMap<Window, Heard>()

function listen(win: Window): Heard {
	const had = windows.get(win)
	if (had) return had
	const doc = win.document
	const tell = (reason: PageLeaveReason) => {
		for (const leave of [...heard.first, ...heard.then]) {
			try {
				leave(reason)
			} catch (e) {
				// One that fails doesn't keep the others from saving.
				console.error(e)
			}
		}
	}
	const hide = () => tell('closing')
	const unload = (e: Event) => {
		tell('closing')
		if ([...heard.asks].some((unsafe) => unsafe())) e.preventDefault()
	}
	const hidden = () => doc.visibilityState === 'hidden' && tell('hidden')
	win.addEventListener('pagehide', hide, true)
	win.addEventListener('beforeunload', unload, true)
	doc.addEventListener('visibilitychange', hidden, true)
	const heard: Heard = {
		first: new Set(),
		then: new Set(),
		asks: new Set(),
		stop() {
			if (heard.first.size + heard.then.size + heard.asks.size) return
			win.removeEventListener('pagehide', hide, true)
			win.removeEventListener('beforeunload', unload, true)
			doc.removeEventListener('visibilitychange', hidden, true)
			windows.delete(win)
		},
	}
	windows.set(win, heard)
	return heard
}

const add = <T>(heard: Heard, to: Set<T>, one: T) => {
	to.add(one)
	return () => {
		if (to.delete(one)) heard.stop()
	}
}

export function onPageLeave(leave: Leave, win: Window = window, first = false): () => void {
	const heard = listen(win)
	// A function of its own, so the same one can be added twice.
	return add(heard, first ? heard.first : heard.then, (reason) => leave(reason))
}

/** The browser asks before closing or reloading ("Leave site?") while `unsafe` answers true. Returns what stops it. */
export function askBeforeLeaving(unsafe: () => boolean, win: Window = window): () => void {
	const heard = listen(win)
	return add(heard, heard.asks, () => unsafe())
}
