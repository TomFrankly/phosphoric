import { untrack } from 'svelte'

/**
 * A value that follows another two animation frames later, for a slide that should start in a
 * frame of its own. A screen that opens often draws something heavy in the same frame (a page of
 * text); a transition is dated from the style change, so after a long frame it is part or all
 * over before its first frame shows, and the screen just cuts. Two frames on, what the new
 * screen drew is painted and the slide runs whole.
 */
export function framesLater<T>(get: () => T): { readonly current: T } {
	let later = $state(untrack(get))
	$effect(() => {
		const now = get()
		if (now === untrack(() => later)) return
		let second = 0
		const first = requestAnimationFrame(() => (second = requestAnimationFrame(() => (later = now))))
		return () => {
			cancelAnimationFrame(first)
			cancelAnimationFrame(second)
		}
	})
	return {
		get current() {
			return later
		},
	}
}
