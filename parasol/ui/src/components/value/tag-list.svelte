<!--
  A row of Tags (@parasolui/ui/tag): a thing's labels, the options picked in a multi-choice value.
  On one line it shows only as many as fit, then a muted "+N" for the rest, whose tooltip lists
  them all; the first tag is always shown and ends in an ellipsis when it alone is too wide.
  With `wrap` every tag is shown, on as many lines as they need. Use it wherever several tags sit
  in a space you don't control the width of: a card, a list row, a table cell. One tag on its own
  is just a Tag.

    <TagList items={[{ label: 'Urgent', hue: 'orange' }, { label: 'Work', hue: 'blue' }]} />
    <TagList items={labels} wrap />
-->
<script lang="ts" module>
	import type { Hue } from '@parasolui/tokens/hues'

	export type TagItem = { label: string; hue?: Hue }

	// One observer for every list on the page: a table has one in each cell of a column. It is also
	// what measures a new list: its first report comes after the frame's own layout and before the
	// paint, so the rows a scroll draws are all measured in one pass of reads, with nothing written
	// in between, instead of each list forcing a style and layout pass as it mounts. A list whose
	// row and "+N" both changed is measured once.
	const measures = new WeakMap<Element, () => void>()
	let observer: ResizeObserver | undefined
	function watch(el: Element, run: () => void) {
		if (typeof ResizeObserver === 'undefined') return () => {}
		observer ??= new ResizeObserver((entries) => {
			const runs = new Set<() => void>()
			for (const e of entries) {
				const fn = measures.get(e.target)
				if (fn) runs.add(fn)
			}
			for (const fn of runs) fn()
		})
		measures.set(el, run)
		observer.observe(el)
		return () => {
			measures.delete(el)
			observer?.unobserve(el)
		}
	}
</script>

<script lang="ts">
	import type { ClassValue } from 'svelte/elements'
	import Tag from '../tag/tag.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { fitCount } from './fit'

	let {
		items,
		wrap = false,
		size = 'sm',
		class: className,
	}: {
		/** The tags, in order: a label and its hue (gray when left out). */
		items: readonly TagItem[]
		/** Show every tag, wrapping onto more lines, instead of one line ending in "+N". */
		wrap?: boolean
		/** The Tags' size: `sm` in a row, a card or a cell; `md` in a detail pane or a header. */
		size?: 'sm' | 'md'
		/** Classes added to the row. */
		class?: ClassValue
	} = $props()

	let root = $state<HTMLElement>()
	let more = $state<HTMLElement>()
	/** How many tags are shown; all of them until the row has been measured. */
	let fit = $state(Infinity)
	/** The room the "+N" takes with its gap, which the first tag leaves free. */
	let reserve = $state(0)

	const shown = $derived(wrap ? items.length : Math.min(fit, items.length))
	const rest = $derived(items.length - shown)
	const all = $derived(items.map((it) => it.label).join(', '))

	function measure() {
		if (!root || !more) return
		const gap = parseFloat(getComputedStyle(root).columnGap) || 0
		const widths = Array.from(root.querySelectorAll<HTMLElement>(':scope > .parasol-tag-list-item'), (el) => el.getBoundingClientRect().width)
		const moreWidth = more.getBoundingClientRect().width
		fit = fitCount(widths, root.clientWidth, gap, moreWidth)
		reserve = moreWidth + gap
	}

	$effect(() => {
		// Measured again when the tags change, the row's width changes, or the "+N" gains a digit.
		void items
		if (wrap || !root || !more) return
		// Observing reports each element's size once, after the next layout and before it paints:
		// that first report measures it, so drawing a table of lists forces no layout of its own.
		if (typeof ResizeObserver === 'undefined') measure()
		const stops = [watch(root, measure), watch(more, measure)]
		return () => stops.forEach((stop) => stop())
	})
</script>

<span bind:this={root} class={['parasol-tag-list', className]} class:wrap style:--more={rest > 0 ? `${reserve}px` : null}>
	{#each items as it, i (i)}
		<!-- A tag that doesn't fit stays in the row, unseen, so its width can still be measured. -->
		<span class="parasol-tag-list-item" data-over={i >= shown ? '' : undefined} aria-hidden={i >= shown ? 'true' : undefined}><Tag label={it.label} hue={it.hue} {size} /></span>
	{/each}
	{#if !wrap && items.length > 1}
		<span bind:this={more} class="parasol-tag-list-more" data-over={rest > 0 ? undefined : ''} aria-hidden={rest > 0 ? undefined : 'true'} aria-label={rest > 0 ? `and ${rest} more: ${all}` : undefined} {@attach shellTooltip(rest > 0 ? all : null)}>+{rest || items.length - 1}</span>
	{/if}
</span>

<style>
	.parasol-tag-list {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		min-width: 0;
		overflow: hidden;
	}
	.parasol-tag-list.wrap {
		flex-wrap: wrap;
	}
	.parasol-tag-list-item {
		display: flex;
		flex: none;
		min-width: 0;
		max-width: 100%;
	}
	/* The first tag gives the "+N" its room and takes the ellipsis when it alone is too wide. */
	.parasol-tag-list:not(.wrap) > .parasol-tag-list-item:first-child {
		max-width: calc(100% - var(--more, 0px));
	}
	/* Out of the row, and so out of its width, but still laid out to be measured. */
	.parasol-tag-list-item[data-over],
	.parasol-tag-list-more[data-over] {
		position: absolute;
		visibility: hidden;
		pointer-events: none;
	}
	.parasol-tag-list-more {
		flex: none;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
</style>
