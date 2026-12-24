/**
 * A toolbar that picks the largest of its forms that fits (design rule 58). The bar has a few
 * forms, 0 the fullest: full labels, then icons only, then a search button for the search field,
 * then a menu for the switcher, and so on. `fitBar` measures the bar itself (never the window)
 * each time its width or its content changes and sets the step, before the browser paints:
 *
 *   let step = $state(0)
 *   <div class="bar" {@attach fitBar({ steps: 4, step: () => step, set: (n) => (step = n) })}>
 *     <SegmentedControl labels={step >= 1 ? 'hide' : 'show'} collapsed={step >= 3} … />
 *     …
 *   </div>
 *
 * The bar's children must not shrink (`flex-shrink: 0`): what a form needs is its natural width.
 * A form's width is remembered once seen, so the bar steps back up exactly when the larger form
 * fits again; when the content changes (a count appears, a button is added) it measures afresh.
 *
 * Measuring a larger form mounts it for a moment, so whatever only the smaller form has (a search
 * button's popover) is torn down and focus inside it is lost. While such a popup is open, `min`
 * keeps the bar at that form or smaller, and `refitBar` lets it grow again once the popup closes:
 *
 *   fitBar({ steps: 4, step: () => step, set: (n) => (step = n), min: () => (searching ? 2 : 0) })
 *   $effect(() => { searching; untrack(() => refitBar(bar)) })
 *
 * `within` fits the bar against a larger box it shares with things that come first (PageHeader's
 * title): the bar steps down until the whole box fits at its natural width, so a title that
 * ellipsizes beside it gets its room back before the bar keeps its longer labels. Only at the last
 * step does the rest of the box give way. Ask the box to fit again when its other content changes.
 */
import { flushSync, untrack } from 'svelte'

export type FitBar = {
	/** The last step: the smallest form the bar has. */
	steps: number
	step: () => number
	set: (step: number) => void
	/** The largest form the bar may take right now (a popup of a smaller form is open). Default 0. */
	min?: () => number
	/** A box the bar shares (a header with a title): the bar steps down until the whole box fits, not just itself. */
	within?: () => HTMLElement | null | undefined
}

/** The width the bar's content needs in its current form (a bar that is a flex item neither grows nor shrinks while measured). */
function natural(bar: HTMLElement, contained = false): number {
	const was = bar.style.width
	const flex = bar.style.flex
	const type = bar.style.containerType
	bar.style.width = 'max-content'
	bar.style.flex = 'none'
	// A size container has no content width of its own: it is measured as a plain box for the moment.
	if (contained) bar.style.containerType = 'normal'
	const w = bar.offsetWidth
	bar.style.width = was
	bar.style.flex = flex
	if (contained) bar.style.containerType = type
	return w
}

const REFIT = 'parasol:fitbar-refit'

/** Ask a fitBar bar to fit again now (its `min` changed: the popup that held it closed). */
export function refitBar(bar: HTMLElement | null | undefined) {
	bar?.dispatchEvent(new Event(REFIT))
}

export function fitBar(opts: FitBar) {
	return (bar: HTMLElement) => {
		/** Read on each fit, not tracked: the attachment sets up once (refitBar asks it to fit again). */
		const least = () => Math.min(opts.min?.() ?? 0, opts.steps)
		/** What each form needed, by step, since the content last changed. */
		let need: number[] = []
		let lastWidth = -1
		/** Set while fitting: setting a step flushes Svelte, whose effects may ask to fit again (refitBar); that waits. */
		let busy = false
		let again = false
		/** What the current form needs: the bar's own width, or the whole box's with the bar in it. */
		const measure = () => {
			const box = opts.within?.()
			return box ? natural(box, true) : natural(bar)
		}
		const go = (to: number) => {
			opts.set(to)
			flushSync()
			return (need[to] = measure())
		}
		const fit = (): void => {
			if (busy) return void (again = true)
			busy = true
			try {
				fitNow()
			} finally {
				busy = false
			}
			if (again) {
				again = false
				lastWidth = -1
				fit()
			}
		}
		const fitNow = () => {
			const box = opts.within?.()
			const width = box ? box.offsetWidth : bar.clientWidth
			if (!width) return
			const min = least()
			// Below the least form allowed (a popup of a smaller one just opened): go there first.
			if (opts.step() < min) go(min)
			let step = opts.step()
			const now = measure()
			// Its own step changes resize the bar's children and report here again: nothing to do, as
			// long as the form it is in fits.
			if (width === lastWidth && now === need[step] && now <= width) return
			// The form needs a different width than it did: the content changed, so what was remembered is stale.
			if (now !== need[step]) need = []
			need[step] = now
			lastWidth = width
			while (need[step] > width && step < opts.steps) need[++step] = go(step)
			// Step back up while the larger form fits (trying it once when its width isn't known yet).
			while (step > min && (need[step - 1] ?? go(step - 1)) <= width) {
				step--
				if (opts.step() !== step) go(step)
			}
			if (opts.step() !== step) go(step)
		}
		const refit = () => {
			lastWidth = -1
			fit()
		}
		bar.addEventListener(REFIT, refit)
		// The first fit is the ResizeObserver's, which reports as soon as it starts watching (before
		// the paint). Fitting here, inside the attachment's setup, would flushSync during Svelte's
		// own flush, which throws when the first fit has to step. Outside any effect, so
		// nothing it reads is tracked either.
		const seen = new ResizeObserver(() => untrack(fit))
		const watch = () => {
			seen.observe(bar)
			for (const child of bar.children) seen.observe(child)
			const box = opts.within?.()
			if (box) {
				seen.observe(box)
				for (const child of box.children) seen.observe(child)
			}
		}
		watch()
		// The bar's children change with its step (a menu in place of a switcher): watch those too.
		const added = new MutationObserver(watch)
		added.observe(bar, { childList: true })
		return () => {
			seen.disconnect()
			added.disconnect()
			bar.removeEventListener(REFIT, refit)
		}
	}
}
