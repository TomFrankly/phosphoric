/**
 * The step a fitting bar is at (rule 58), handed to the kit parts inside it. PageHeader's
 * actions and ListToolbar measure themselves with fitBar and provide their step here, so a
 * SegmentedControl or BarButton inside one steps down on its own: no snippet, no breakpoints.
 *
 *   0 full    every label as written
 *   1 short   an option's or button's `short` label (the full one in its tooltip)
 *   2 icons   switchers and secondary buttons show icons only (labels move to their tooltips)
 *   3 menu    a switcher becomes a menu of its choices; a primary button goes icon-only too
 *
 * An app's own bar can do the same: put fitBar on it and call `provideBarStep(() => step)` in the
 * component that owns the bar. Outside any bar the step is 0.
 */
import { getContext, setContext } from 'svelte'

export const BAR_STEP = { full: 0, short: 1, icons: 2, menu: 3 } as const
/** The last of the kit's steps (fitBar's `steps` for a bar of kit parts). */
export const BAR_STEPS = BAR_STEP.menu

const KEY = Symbol('parasol:bar-step')

/** Gives the parts inside this component the bar's step. */
export function provideBarStep(step: () => number) {
	setContext(KEY, step)
}

/** The step of the fitting bar this part sits in (0 outside one). Call it in a component's setup; read the getter reactively. */
export function barStep(): () => number {
	return getContext<(() => number) | undefined>(KEY) ?? (() => 0)
}

/** Large density (flourish 88): `data-parasol-density="large"` on any element. Inside it, BarButtons keep their labels. */
export const LARGE_DENSITY = "[data-parasol-density='large']"

// One observer for the page, however many parts are listening: density changes are rare.
const listeners = new Set<() => void>()
let observer: MutationObserver | undefined

/**
 * Calls `set` with whether `node` sits inside Large density, now and whenever a `data-parasol-density`
 * changes anywhere on the page. Returns the clean-up, so it can be the body of an attachment.
 */
export function watchLargeDensity(node: Element, set: (large: boolean) => void): () => void {
	const read = () => set(!!node.closest(LARGE_DENSITY))
	read()
	listeners.add(read)
	if (!observer && typeof MutationObserver !== 'undefined') {
		observer = new MutationObserver(() => listeners.forEach((fn) => fn()))
		observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-parasol-density'], subtree: true })
	}
	return () => {
		listeners.delete(read)
		if (!listeners.size) {
			observer?.disconnect()
			observer = undefined
		}
	}
}
