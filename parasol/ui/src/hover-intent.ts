// Hover intent: act on what the person is about to open, not on every pass of the pointer.
//
// `hoverIntent` calls `onenter` once the pointer has rested on an element for `delay` ms (a pointer
// sweeping across a list on its way elsewhere never stays that long) and `onleave` when it goes.
// Only real moves count (pointer-intent.ts, rule 21): a list that scrolls or re-renders under a
// still pointer starts nothing. A hover peek (a preview card after a pause) is built on it.
//
// `prefetchIntent` (flourish 134, "Instant on hover") starts loading what a row or link opens
// before the click: after a short rest (PREFETCH_DELAY_MS), on press (the click is ~100ms away), or
// when the keyboard focuses it. It runs once per visit; the app keeps what it already loaded.
//
//   <a href="/docs/42" {@attach prefetchIntent(() => preload('/docs/42'))}>Spec</a>
//   <SidebarItem label="Inbox" href="#/inbox" prefetch={() => inbox.load()} />
import type { Attachment } from 'svelte/attachments'
import { isRealPointerMove } from './pointer-intent'

/** How long the pointer rests on a row or link before its prefetch starts (ms). */
export const PREFETCH_DELAY_MS = 65

export interface HoverIntentOptions {
	/** How long the pointer has to rest before `onenter` (ms). */
	delay: number
	/** The pointer rested on the element. */
	onenter: (node: HTMLElement) => void
	/** The pointer left (only after `onenter`). */
	onleave?: (node: HTMLElement) => void
}

/** `{@attach hoverIntent({ delay, onenter, onleave })}`: see the top of this file. */
export function hoverIntent(options: HoverIntentOptions): Attachment<HTMLElement> {
	return (node) => {
		let timer: ReturnType<typeof setTimeout> | undefined
		let inside = false
		const onmove = (event: PointerEvent) => {
			if (event.pointerType === 'touch' || inside || timer !== undefined || !isRealPointerMove(event)) return
			timer = setTimeout(() => {
				timer = undefined
				inside = true
				options.onenter(node)
			}, options.delay)
		}
		const onout = () => {
			clearTimeout(timer)
			timer = undefined
			if (!inside) return
			inside = false
			options.onleave?.(node)
		}
		node.addEventListener('pointermove', onmove)
		node.addEventListener('pointerleave', onout)
		return () => {
			clearTimeout(timer)
			node.removeEventListener('pointermove', onmove)
			node.removeEventListener('pointerleave', onout)
		}
	}
}

/** `{@attach prefetchIntent(load)}`: runs `load` when the person is about to open this (see the top). */
export function prefetchIntent(load: () => void, { delay = PREFETCH_DELAY_MS }: { delay?: number } = {}): Attachment<HTMLElement> {
	return (node) => {
		// Once per visit: the pointer or the focus has to leave before it runs again.
		let done = false
		const run = () => {
			if (done) return
			done = true
			load()
		}
		const hover: (() => void) | void = hoverIntent({
			delay,
			onenter: run,
			onleave: () => {
				if (!node.matches(':focus-within')) done = false
			},
		})(node)
		const onfocus = () => {
			if (node.matches(':focus-visible, :has(:focus-visible)')) run()
		}
		const onblur = () => {
			if (!node.matches(':hover')) done = false
		}
		node.addEventListener('pointerdown', run)
		node.addEventListener('focusin', onfocus)
		node.addEventListener('focusout', onblur)
		return () => {
			if (hover) hover()
			node.removeEventListener('pointerdown', run)
			node.removeEventListener('focusin', onfocus)
			node.removeEventListener('focusout', onblur)
		}
	}
}
