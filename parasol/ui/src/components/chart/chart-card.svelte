<!--
  The frame every chart sits in (Chart styles 4 · Soft gradient): a hairline card with the title,
  an optional sub line, a control on the right (a SegmentedControl or Select for the period), then
  an optional Metric with its Delta, the Legend, and the chart. While a mark inside is focused
  (pointer or keyboard), the Metric shows that mark's value and the sub line its name;
  `follow={false}` keeps both as they are, and the mark's name and value show only in the chart's
  tooltip. The card never changes size on hover: the sub line is one line, drawn only for a
  `description`, so a focused mark never adds or wraps a line. The Legend's
  keys hide and show their series, and the chart rescales to what is left. A table button beside the
  control shows the chart's numbers as a table in the chart's place (`table={false}` leaves it
  out). Search words: chart card, KPI card, dashboard tile, widget, panel, data table, show as table.

    <ChartCard title="Visitors" description="Nov 1 – Nov 30" value={32956} delta={8.4}
      legend={[{ name: 'This period' }, { name: 'Previous period', color: 'var(--parasol-chart-compare)' }]}>
      <LineChart labels={days} series={[thisPeriod, previous]} compare />
    </ChartCard>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { cn } from '../../utils.js'
	import { Toggle } from '../toggle'
	import ParasolIcon from '../../icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { ChartFocus, provideChartFocus, type ChartFormat } from './chart-scale.svelte.js'
	import Metric from './metric.svelte'
	import Delta from './delta.svelte'
	import Legend from './legend.svelte'
	import { Skeleton } from '../skeleton'

	let {
		title,
		description,
		control,
		value,
		format = 'number',
		delta,
		deltaLabel,
		better = 'up',
		legend,
		table = true,
		rowHeader,
		follow = true,
		loading = false,
		loadingHeight = 220,
		children,
		class: className,
	}: {
		/** The card's title, top left. */
		title: string
		/** The sub line under the title (a date range), one line that truncates; while a mark is focused it shows that mark's name instead, unless `follow` is off. */
		description?: string
		/** Right of the title: the period switcher or a Select. */
		control?: Snippet
		/** The headline number. */
		value?: number
		/** How the headline `value` reads: 'number', 'compact', 'currency', 'percent', 'duration' or your own function. Default: 'number'. */
		format?: ChartFormat
		/** Change in percent beside the number. */
		delta?: number
		/** What `delta` compares against, read after it by screen readers as a KpiRow tile's sub line is ("+8.4% vs. previous 30 days"). Default: 'vs previous period'. */
		deltaLabel?: string
		/** Which way `delta` is good: `down` for a measure where less is better (errors, churn), so a fall shows green. Default: 'up'. */
		better?: 'up' | 'down'
		/** Series keys, named as the series are; pass them for any chart with two or more series. */
		legend?: { name: string; color?: string }[]
		/** The button that shows the chart's numbers as a table (default on, when the chart gives its numbers). */
		table?: boolean
		/** The heading of the table's first column, over the rows' names ("Month", "Page"). Default: the chart's own ('Name' for a DonutChart or BarList, 'Point' for a ScatterChart), else 'Label'. */
		rowHeader?: string
		/** The headline and the sub line show the focused mark's value and name while one is focused. Off, they stay fixed and the mark shows only in the chart's tooltip. Default: true. */
		follow?: boolean
		/** The numbers are on their way: skeletons stand in for the headline, the legend and the chart, at their heights, so the card doesn't move when the data lands. Give the chart's `height` as `loadingHeight` if it isn't 220. */
		loading?: boolean
		/** The chart's height in px while `loading`: the `height` given to the chart inside. Default: 220. */
		loadingHeight?: number
		/** The chart, drawn under the number and legend. */
		children: Snippet
		/** Classes added to the card. */
		class?: string
	} = $props()

	const focus = provideChartFocus(new ChartFocus())
	const sub = $derived((follow ? focus.label : null) ?? description)
	let asTable = $state(false)
	let body = $state<HTMLElement | null>(null)
	/** The chart's height when the table took its place, so the card keeps its size. */
	let tableHeight = $state(0)
	// While loading the chart isn't drawn yet, so the button stands in, disabled, keeping the header's height.
	const canTable = $derived(table && (!!focus.table || loading))
	const showTable = $derived(asTable && canTable)

	function flip(on: boolean) {
		if (on) tableHeight = body?.offsetHeight ?? 0
		asTable = on
	}
</script>

<section class={cn('parasol-chart-card', className)} aria-label={title} aria-busy={loading || undefined}>
	<header class="parasol-chart-card-head">
		<div class="min-w-0">
			<h3 class="parasol-chart-card-title">{title}</h3>
			{#if description}
				<p class="parasol-chart-card-sub">{sub}</p>
			{/if}
		</div>
		{#if control || canTable}
			<div class="parasol-chart-card-tools">
				{#if control}{@render control()}{/if}
				{#if canTable}
					<Toggle size="sm" class="px-0 text-muted-foreground" aria-label="Show as table" pressed={asTable && !loading} onPressedChange={flip} disabled={loading} {@attach shellTooltip('Show as table')}>
						<ParasolIcon name="lucide:table-2" />
					</Toggle>
				{/if}
			</div>
		{/if}
	</header>
	{#if loading && value != null}
		<div class="parasol-chart-card-num loading"><Skeleton width="6rem" height="80%" /></div>
	{:else if value != null}
		<div class="parasol-chart-card-num">
			<Metric {value} {format} {follow} />
			{#if delta != null}<Delta value={delta} {better} label={deltaLabel} />{/if}
		</div>
	{/if}
	{#if legend?.length}<Legend items={legend} />{/if}
	{#if loading}
		<div class="parasol-chart-card-body"><Skeleton height="{loadingHeight}px" /></div>
	{:else}
		<!-- The chart stays mounted under the table: it is what gives the table its numbers. -->
		<div class="parasol-chart-card-body" bind:this={body} hidden={showTable}>{@render children()}</div>
	{/if}
	{#if showTable && focus.table && !loading}
		<div class="parasol-chart-card-table" style:height={tableHeight ? `${tableHeight}px` : undefined}>
			<table>
				<thead>
					<tr>
						{#each focus.table.head as h, i (i)}<th scope="col">{i === 0 ? (rowHeader ?? (h || 'Label')) : h}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each focus.table.rows as row, r (r)}
						<tr>
							{#each row as cell, i (i)}
								{#if i === 0}<th scope="row">{cell}</th>{:else}<td>{cell}</td>{/if}
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<style>
	.parasol-chart-card {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-width: 0;
		padding: 1rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--card, var(--background));
		container-type: inline-size;
	}
	.parasol-chart-card-head {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
	}
	.parasol-chart-card-tools {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		flex-shrink: 0;
		margin-inline-start: auto;
	}
	.parasol-chart-card-title {
		margin: 0;
		font-size: var(--parasol-type-body, 0.8125rem);
		font-weight: 500;
		color: var(--foreground);
	}
	/* One line, whatever it holds (a date range, a focused mark's long name), so hovering never resizes the card. */
	.parasol-chart-card-sub {
		height: 1lh;
		margin: 0.0625rem 0 0;
		overflow: hidden;
		font-size: var(--parasol-type-label, 0.75rem);
		color: var(--muted-foreground);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* The Metric's line height, so a skeleton or a Delta in it never changes the card's height. */
	.parasol-chart-card-num {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		min-width: 0;
		min-height: calc(var(--parasol-type-chart-number) * 1.15);
		white-space: nowrap;
	}
	.parasol-chart-card-num.loading {
		align-items: center;
		height: calc(var(--parasol-type-chart-number) * 1.15);
	}
	.parasol-chart-card-body {
		min-width: 0;
		margin-top: 0.125rem;
	}
	.parasol-chart-card-table {
		min-height: 6rem;
		margin-top: 0.125rem;
		overflow: auto;
		overscroll-behavior: none;
		font-size: var(--parasol-type-label, 0.75rem);
		font-variant-numeric: tabular-nums;
	}
	.parasol-chart-card-table table {
		width: 100%;
		border-collapse: collapse;
	}
	.parasol-chart-card-table th,
	.parasol-chart-card-table td {
		padding: 0.25rem 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: end;
		white-space: nowrap;
	}
	.parasol-chart-card-table th:first-child {
		padding-inline-start: 0;
		text-align: start;
	}
	.parasol-chart-card-table td:last-child,
	.parasol-chart-card-table th:last-child {
		padding-inline-end: 0;
	}
	.parasol-chart-card-table thead th {
		position: sticky;
		top: 0;
		background: var(--card, var(--background));
		font-weight: 500;
		color: var(--muted-foreground);
	}
	.parasol-chart-card-table tbody th {
		font-weight: 400;
		color: var(--muted-foreground);
	}
	.parasol-chart-card-table td {
		color: var(--foreground);
	}
</style>
