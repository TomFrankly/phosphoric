<!--
  A ranked list: a name and a value per row, with a tinted bar behind the row as long as its value.
  For top pages, referrers, countries: anything with names too long for a column chart's axis.
  Rows can be links or buttons (`href`, `onselect`). Search words: bar list, top list, ranking,
  leaderboard, breakdown, horizontal bars. Inside a ChartCard its rows are the card's table.

    <BarList items={[{ name: '/pricing', value: 4210 }, { name: '/docs', value: 3120 }]} />
-->
<script lang="ts">
	import { appHref } from '../value/fit.js'
	import { cssColor } from '../../css-value.js'
	import { axisMax, chartFocus, formatValue, seriesColor, shareTable, type ChartFormat, type BarListItem } from './chart-scale.svelte.js'

	let {
		items,
		format = 'number',
		color,
		max,
		onselect,
		label = 'Ranked list',
		valueHeader = 'Value',
	}: {
		/** The rows, in the order shown: each a `name`, a `value`, and an optional `href` (a link) and `color`. */
		items: BarListItem[]
		/** How values read: 'number', 'compact' (1.2K), 'currency', 'percent', 'duration' (seconds as 3m 12s) or your own function. Default: 'number'. */
		format?: ChartFormat
		/** The bars' color (default: the first series color). */
		color?: string
		/** The value of a full bar (default: the largest). */
		max?: number
		/** Makes every row without an `href` a button; called with the row's item. */
		onselect?: (item: BarListItem) => void
		/** The list's name, for screen readers. Default: 'Ranked list'. */
		label?: string
		/** The heading of the numbers' column in a ChartCard's table ("Clicks", "Sign-ups"). Default: 'Value'. */
		valueHeader?: string
	} = $props()

	const top = $derived(max ?? axisMax(items.map((i) => i.value)))
	shareTable(chartFocus(), () => ({ head: ['Name', valueHeader], rows: items.map((it) => [it.name, formatValue(it.value, format)]) }))
</script>

<ul class="parasol-bar-list" aria-label={label}>
	{#each items as it (it.name)}
		{@const pct = Math.max(0, Math.min(100, (it.value / top) * 100))}
		<li style:--bar="{pct}%" style:--c={seriesColor(0, cssColor(it.color) ?? color)}>
			{#if it.href && appHref(it.href)}
				<a class="parasol-bar-row" href={appHref(it.href)}><span class="parasol-bar-name">{it.name}</span><b>{formatValue(it.value, format)}</b></a>
			{:else if onselect}
				<button type="button" class="parasol-bar-row" onclick={() => onselect(it)}><span class="parasol-bar-name">{it.name}</span><b>{formatValue(it.value, format)}</b></button>
			{:else}
				<div class="parasol-bar-row"><span class="parasol-bar-name">{it.name}</span><b>{formatValue(it.value, format)}</b></div>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.parasol-bar-list {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--parasol-type-body, 0.8125rem);
	}
	.parasol-bar-row {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 1.875rem;
		padding: 0 0.625rem;
		border: 0;
		border-radius: calc(var(--radius) - 4px);
		background: none;
		color: var(--foreground);
		font: inherit;
		text-align: start;
		text-decoration: none;
		isolation: isolate;
	}
	.parasol-bar-row::before {
		content: '';
		position: absolute;
		inset: 0 auto 0 0;
		z-index: -1;
		width: var(--bar);
		border-radius: inherit;
		background: color-mix(in oklab, var(--c) 22%, transparent);
	}
	a.parasol-bar-row,
	button.parasol-bar-row {
		cursor: pointer;
	}
	@media (hover: hover) {
		a.parasol-bar-row:hover::before,
		button.parasol-bar-row:hover::before {
			background: color-mix(in oklab, var(--c) 32%, transparent);
		}
	}
	.parasol-bar-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-bar-row b {
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
</style>
