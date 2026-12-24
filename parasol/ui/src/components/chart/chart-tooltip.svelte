<!--
  The tooltip on a chart mark: a title, then a row per series (colour key, name, value). It wears
  the kit's tooltip surface ([data-parasol-tooltip] tokens: inverted fill, no border), so it matches
  every other tooltip. Every chart draws it for the mark the pointer or keyboard is on; use it
  yourself only in a chart of your own. `x` and `y` are the mark's point inside the plot; it sits
  above it, kept inside `width`. Search words: chart tooltip, hover card, data label.
-->
<script lang="ts">
	import { cn } from '../../utils.js'
	import { cssColor } from '../../css-value.js'
	import { tooltipSurfaceClass } from '../tooltip/tooltip.variants.js'
	import type { ChartTooltipRow } from './chart-scale.svelte.js'

	let {
		x,
		y,
		width,
		title,
		rows = [],
	}: {
		/** The mark's x position inside the plot (px); the tooltip sits to its right, or its left near the right edge. */
		x: number
		/** The mark's y position inside the plot (px); the tooltip sits above it. */
		y: number
		/** The plot's width: the tooltip flips to the left of `x` near the right edge. */
		width: number
		/** The tooltip's first line: the label of the mark pointed at. */
		title: string
		/** A row per series: its `name`, `value` (already formatted) and color key. */
		rows?: ChartTooltipRow[]
	} = $props()

	let w = $state(0)
	let h = $state(0)
	const left = $derived(Math.max(0, Math.min(x + 12 + w > width ? x - 12 - w : x + 12, width - w)))
	const top = $derived(Math.max(-h / 2, y - h - 10))
</script>

<div
	data-slot="chart-tooltip"
	data-parasol-tooltip
	class={cn(tooltipSurfaceClass, 'parasol-chart-tip pointer-events-none absolute top-0 left-0 z-10 flex-col items-stretch gap-0.5')}
	style:transform="translate({left}px, {top}px)"
	bind:clientWidth={w}
	bind:clientHeight={h}
	role="presentation"
>
	<div class="font-medium">{title}</div>
	{#each rows as r (r.name)}
		<div class="parasol-chart-tip-row">
			<i style:background={cssColor(r.color) ?? 'transparent'}></i>
			<span class="text-muted-foreground">{r.name}</span>
			<b>{r.value}</b>
		</div>
	{/each}
</div>

<style>
	.parasol-chart-tip {
		min-width: 8.5rem;
		white-space: nowrap;
	}
	.parasol-chart-tip-row {
		display: grid;
		grid-template-columns: 0.5rem 1fr auto;
		align-items: center;
		gap: 0.4375rem;
	}
	.parasol-chart-tip-row i {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 2px;
	}
	.parasol-chart-tip-row b {
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
</style>
