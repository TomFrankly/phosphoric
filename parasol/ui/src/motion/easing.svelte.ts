/**
 * Whether a pane's width is easing right now (DockPane opening, closing or resetting). While it
 * is, the area beside it changes width every frame; a part that lays itself out to its width (the
 * table's columns filling their pane, rule 78) waits for the ease to end and lays out once, so
 * the frames stay smooth (rule 12).
 *
 *   import { paneEasing } from '@parasolui/ui/motion'
 *   $effect(() => { const w = measured; if (!paneEasing.on) room = w })
 *
 * `change` says how much narrower the panes leave what's beside them once they're done, so a part
 * can lay out once at the end's width (a gallery's cards) rather than wait for it.
 */
import { untrack } from 'svelte'

class PaneEasing {
	#n = $state(0)
	/** Panes told to open or shut whose ease hasn't started yet (it starts on the next frame). */
	#soon = $state(0)
	#change = $state(0)
	/** True while any pane's width eases. */
	get on() {
		return this.#n > 0
	}
	/**
	 * While panes are about to ease or easing: how many px narrower they leave the area beside them
	 * once done (negative: wider), as each said in `expect`. Null while none is.
	 */
	get change(): number | null {
		return this.#soon > 0 || this.#n > 0 ? this.#change : null
	}
	/** Nothing eases or is about to: the next ease starts its `change` from 0. */
	#idle() {
		if (!this.#soon && !this.#n) this.#change = 0
	}
	/**
	 * A pane was just told to open or shut: its ease starts on the next frame, so `after` waits from
	 * now (work started in the same task waits for it). Two frames later it's down to whether the
	 * ease runs (none with reduced motion). `change`: how many px narrower the pane leaves what's
	 * beside it once it's done (negative: wider).
	 */
	expect(change = 0) {
		if (typeof requestAnimationFrame === 'undefined') return
		this.#change += change
		this.#soon++
		requestAnimationFrame(() =>
			requestAnimationFrame(() => {
				this.#soon--
				this.#idle()
			}),
		)
	}
	/** Runs `fn` now if no pane eases or is about to, else once none does. Returns a cancel. */
	after(fn: () => void): () => void {
		const on = () => untrack(() => this.#soon > 0 || this.on)
		if (!on() || typeof requestAnimationFrame === 'undefined') return fn(), () => {}
		let frame = 0
		const check = () => (on() ? (frame = requestAnimationFrame(check)) : ((frame = 0), fn()))
		frame = requestAnimationFrame(check)
		return () => cancelAnimationFrame(frame)
	}
	/** On the element whose width eases: counts its width transitions while they run. */
	track = (el: HTMLElement) => {
		let running = false
		const start = (e: TransitionEvent) => {
			if (e.target !== el || e.propertyName !== 'width' || running) return
			running = true
			this.#n++
		}
		const end = (e: TransitionEvent) => {
			if (e.target !== el || e.propertyName !== 'width' || !running) return
			running = false
			this.#n--
			this.#idle()
		}
		el.addEventListener('transitionrun', start)
		el.addEventListener('transitionend', end)
		el.addEventListener('transitioncancel', end)
		return () => {
			el.removeEventListener('transitionrun', start)
			el.removeEventListener('transitionend', end)
			el.removeEventListener('transitioncancel', end)
			if (running) this.#n--
			this.#idle()
		}
	}
}

export const paneEasing = new PaneEasing()
