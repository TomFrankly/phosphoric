/**
 * `disclose`: animate a pane that opens or closes when state flips, without animating its height
 * (design rules, motion; the pane's CSS has no height/grid-rows transition). Call it in a component's
 * script:
 *
 *   let pane = $state<HTMLElement | null>(null)
 *   disclose(() => pane, () => open, () => animationMs('medium'))
 *
 * `key` is what makes the pane change size (the open flag, a computed height). Just before the DOM
 * updates for a new key the pane's height and what follows it are measured; after, the pane is at its
 * final height and `playResize` (flip.ts) clips it open or shut while the followers slide with
 * transforms. A duration of 0, or reduced motion (the OS setting or `setMotion('reduced')`), skips all of it.
 */
import { followers } from './reveal'
import { playResize, snapshotResize, type ResizeSnapshot } from './flip'

export function disclose(
	node: () => HTMLElement | null | undefined,
	key: () => unknown,
	duration: () => number,
	options: { easing?: string; axis?: 'x' | 'y' } = {},
): void {
	let snap: ResizeSnapshot | null = null
	$effect.pre(() => {
		key()
		const el = node()
		snap = el && duration() > 0 ? snapshotResize(el, followers(el), options.axis) : null
	})
	$effect(() => {
		key()
		const el = node()
		const taken = snap
		snap = null
		if (el && taken) playResize(el, taken, { duration: duration(), easing: options.easing })
	})
}

/**
 * The same for a pane in a list or `{#each}` (where `disclose()` can't be called per item):
 * `{@attach discloseAttach(() => open, () => duration)}`.
 */
export function discloseAttach(
	key: () => unknown,
	duration: () => number,
	options: { easing?: string; axis?: 'x' | 'y' } = {},
) {
	return (node: HTMLElement) => {
		disclose(() => node, key, duration, options)
	}
}
