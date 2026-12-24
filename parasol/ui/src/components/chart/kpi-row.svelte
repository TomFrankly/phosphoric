<!--
  A row of headline numbers, each with its label, change and an optional sparkline: the top of a
  dashboard. Tiles share one hairline card, split by hairlines, and wrap to two columns when the
  row is narrow. Tiles can be links or buttons (`href`, `onselect`), say to the list behind a count.
  A tile's `sub` is a line under its number saying what it's measured against, and its `tip` an
  info button after its label with a short explanation in a tooltip. Every row of a tile has a
  fixed height, so tiles line up, and `loading` draws skeletons at those heights so the row doesn't
  move when the numbers land. Search words: KPI row, stats, stat tiles, scorecard, metrics strip,
  summary, info tip, loading.

    <KpiRow items={[{ label: 'Visitors', value: 32956, delta: 8.4, values: trend, sub: 'vs. previous 30 days' }, …]} />
-->
<script lang="ts">
	import type { KpiItem } from './chart-scale.svelte.js'
	import Metric from './metric.svelte'
	import Delta from './delta.svelte'
	import Sparkline from './sparkline.svelte'
	import { Skeleton } from '../skeleton'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { appHref } from '../value/fit.js'

	let {
		items,
		onselect,
		loading = false,
		label = 'Key numbers',
	}: {
		/** The tiles, in order: each a `label`, a `value`, and optionally its `format`, `delta`, sparkline `values`, `sub`, `tip` and `href`. */
		items: KpiItem[]
		/** Makes every tile without an `href` a button that hands back its item. */
		onselect?: (item: KpiItem) => void
		/** The numbers are on their way: each tile keeps its label and draws skeletons at its number's, sub line's and sparkline's heights. Give a tile that will have a sparkline `values: []` meanwhile. */
		loading?: boolean
		/** The row's accessible name. Default: 'Key numbers'. */
		label?: string
	} = $props()

	// A row where any tile has a sub line or a sparkline gives every tile the room, so they line up.
	const anySub = $derived(items.some((it) => it.sub))
	const anySpark = $derived(items.some((it) => it.values != null && (loading || it.values.length)))
</script>

{#snippet tile(it: KpiItem)}
	<span class="parasol-kpi-label" class:has-tip={!!it.tip} {@attach shellTooltip({ text: it.label, truncated: true })}>{it.label}</span>
	{#if loading}
		<span class="parasol-kpi-num">
			<span class="parasol-kpi-ghost" aria-hidden="true"><Metric value={0} size="sm" follow={false} /><Delta value={1} /></span>
			<Skeleton class="parasol-kpi-num-skeleton" width="4.5rem" />
		</span>
		{#if anySub}<span class="parasol-kpi-sub"><Skeleton width="7rem" height="70%" /></span>{/if}
		{#if anySpark}<span class="parasol-kpi-spark"><Skeleton height="100%" /></span>{/if}
	{:else}
		<span class="parasol-kpi-num">
			<Metric value={it.value} format={it.format} size="sm" follow={false} />
			{#if it.delta != null}<Delta value={it.delta} better={it.better} label={it.sub} />{:else}<span class="parasol-kpi-ghost" aria-hidden="true"><Delta value={1} /></span>{/if}
		</span>
		<!-- A Delta reads the sub line as what it compares against, so a screen reader doesn't hear it twice. -->
		{#if anySub}<span class="parasol-kpi-sub" aria-hidden={it.delta != null && !!it.sub ? 'true' : undefined}>{it.sub ?? ''}</span>{/if}
		{#if anySpark}<span class="parasol-kpi-spark">{#if it.values?.length}<Sparkline values={it.values} color={it.color} height={28} />{/if}</span>{/if}
	{/if}
{/snippet}

<ul class="parasol-kpi-row" aria-label={label} aria-busy={loading || undefined}>
	{#each items as it (it.label)}
		<li class="parasol-kpi-cell">
			{#if it.href && appHref(it.href) && !loading}
				<a class="parasol-kpi" href={appHref(it.href)} aria-current={it.current ? 'page' : undefined}>{@render tile(it)}</a>
			{:else if onselect && !loading}
				<button type="button" class="parasol-kpi" aria-pressed={it.current ?? undefined} onclick={() => onselect(it)}>{@render tile(it)}</button>
			{:else}
				<div class="parasol-kpi">{@render tile(it)}</div>
			{/if}
			<!-- Beside the tile, not in it: a link or a button can't hold another button. -->
			{#if it.tip}
				<Button variant="ghost" size="icon-xs" class="parasol-kpi-tip text-muted-foreground" aria-label="About {it.label}: {it.tip}" {@attach shellTooltip(it.tip)}>
					<ParasolIcon name="lucide:info" />
				</Button>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.parasol-kpi-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--card, var(--background));
		overflow: hidden;
	}
	.parasol-kpi-cell {
		position: relative;
		display: flex;
		min-width: 0;
		/* Hairlines between tiles, whichever way they wrap. */
		box-shadow:
			-1px 0 0 var(--border),
			0 -1px 0 var(--border);
	}
	.parasol-kpi {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
		padding: 0.875rem 1rem;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		text-decoration: none;
	}
	a.parasol-kpi,
	button.parasol-kpi {
		cursor: pointer;
	}
	a.parasol-kpi:hover,
	button.parasol-kpi:hover,
	.parasol-kpi[aria-current='page'],
	.parasol-kpi[aria-pressed='true'] {
		background: var(--accent);
	}
	a.parasol-kpi:focus-visible,
	button.parasol-kpi:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		/* Inside the tile: the row clips its corners. */
		outline-offset: calc(-1 * var(--parasol-focus-ring-width));
	}
	.parasol-kpi-label,
	.parasol-kpi-sub {
		height: 1lh;
		overflow: hidden;
		font-size: var(--parasol-type-label, 0.75rem);
		color: var(--muted-foreground);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Room at the label's end for the info button, which sits over the tile's top corner. */
	.parasol-kpi-label.has-tip {
		padding-inline-end: 1.25rem;
	}
	:global(.parasol-kpi-tip) {
		position: absolute;
		top: 0.625rem;
		inset-inline-end: 0.5rem;
	}
	.parasol-kpi-sub {
		display: flex;
		align-items: center;
	}
	/* The number's line is always as tall as a Metric with a Delta on its baseline: a tile without a
	   Delta, or a skeleton while loading, holds the same line with an invisible one, so nothing moves. */
	.parasol-kpi-num {
		position: relative;
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		min-width: 0;
		white-space: nowrap;
	}
	.parasol-kpi-ghost {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		width: 0;
		overflow: hidden;
		visibility: hidden;
	}
	.parasol-kpi-num :global(.parasol-kpi-num-skeleton) {
		position: absolute;
		inset-block: 10%;
		inset-inline-start: 0;
		height: auto;
	}
	.parasol-kpi-spark {
		display: block;
		height: 28px;
	}
</style>
