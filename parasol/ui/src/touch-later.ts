/**
 * Code only a finger needs (a sheet's drag, a block's hold), loaded apart from the page's first
 * code: once the page has drawn and is idle where a finger can be used, or the first time it's asked
 * for. `whenTouched` does that for a module, `touchLater` for what an element's touches go to; a
 * touch that starts before the code is in is kept and played back in order, so none is lost.
 */
import { whenFirstContent } from './first-content'

const idle = (load: () => void): (() => void) => (typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches ? whenFirstContent(load) : () => {})

/** `fetch`'s module, fetched once; a failed fetch is tried again the next time. */
export function whenTouched<M>(fetch: () => Promise<M>): () => Promise<M> {
	let loading: Promise<M> | undefined
	const load = () =>
		(loading ??= fetch().catch((err) => {
			loading = undefined
			throw err
		}))
	idle(() => void load().catch(() => {}))
	return load
}

const TYPES = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'contextmenu'] as const

/**
 * `el`'s touches go to what `hears` gives. Until it's in they wait, and `ours(event, first)` says
 * whether the browser must leave this one alone meanwhile (no scroll, no click), as the code will.
 * Events keep their own `timeStamp`, so time the gesture by those.
 */
export function touchLater(el: HTMLElement, hears: () => Promise<(event: Event) => void>, ours: (event: Event, first: Event) => boolean): () => void {
	let hear: ((event: Event) => void) | undefined
	let loading = false
	let gone = false
	let kept: Event[] = []
	const load = () => {
		if (loading || hear) return
		loading = true
		hears().then(
			(code) => {
				if (gone) return
				hear = code
				for (const event of kept) hear(event)
				kept = []
			},
			(err) => {
				loading = false
				kept = []
				console.error("The code for touch didn't load", err)
			},
		)
	}
	const on = (event: Event) => {
		if (hear) return hear(event)
		if (event.type === 'touchstart') {
			kept = []
			load()
		} else if (!kept.length) return
		kept.push(event)
		if (event.cancelable && ours(event, kept[0])) event.preventDefault()
	}
	const calm = idle(load)
	// touchmove isn't passive: a finger that moves a thing doesn't scroll the page.
	for (const type of TYPES) el.addEventListener(type, on, { passive: type === 'touchstart' })
	return () => {
		gone = true
		calm()
		for (const type of TYPES) el.removeEventListener(type, on)
	}
}
