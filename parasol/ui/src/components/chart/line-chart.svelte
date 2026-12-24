<!--
  A line chart: one or more series over the same labels (days, months). The first series gets a
  soft gradient underneath; with `compare` the last series is a previous period, drawn as a dashed
  ink line. Pointing at the plot, or ← → with it focused, shows a crosshair with a dot on every
  series and a tooltip, and a ChartCard's number follows. No gridlines: a baseline, and the axis
  labelled at 0 and its top. A `reference` is a threshold drawn as a dashed line named at its
right end ("Pause at 5%"), and the axis always reaches it. `zero={false}` (or a `min`) starts the
axis near the data instead of at 0, with a middle tick, so a total moving from 2,050 to 2,094
reads as a rise. Search words: line graph, trend, time series, over time, comparison, threshold,
reference line, goal line, target line. `titles` gives each point a full name ("Dec 2026") for
the tooltip, the table and screen readers, while `labels` stay short on the axis.

    <LineChart labels={days} series={[{ name: 'This period', values }, { name: 'Previous', values: prev }]} compare />
    <LineChart labels={days} series={[{ name: 'Bounce rate', values }]} format="percent" reference={{ value: 5, label: 'Pause at 5%' }} />

  For parts of a whole over time use AreaChart; for counts per bucket, BarChart.
-->
<script lang="ts">
	import { axisRange, chartFocus, chartId, formatValue, linePath, seriesColor, seriesTable, shareTable, shownSeries, STYLE, tickValue, markText, type ChartFormat, type ChartSeries, type ChartTooltipRow } from './chart-scale.svelte.js'
	import ChartTooltip from './chart-tooltip.svelte'
	import './chart.css'

	let {
		labels,
		titles,
		series,
		compare = false,
		fill = true,
		format = 'number',
		height = 220,
		label,
		reference,
		zero = true,
		min,
	}: {
		/** The labels along the x axis, one per value (days, months). */
		labels: string[]
		/** Each point's full name, in the order of `labels` ("Dec 2026", "Week of Dec 1, 2026"): the tooltip's title, the table's row and what a screen reader hears. Default: the labels. */
		titles?: string[]
		/** The lines: each a `name`, one value per label and an optional `color`. */
		series: ChartSeries[]
		/** The last series is a comparison (a previous period): dashed, in ink. */
		compare?: boolean
		/** A gradient under the first series. */
		fill?: boolean
		/** How values read: 'number', 'compact' (1.2K), 'currency', 'percent', 'duration' (seconds as 3m 12s) or your own function. Default: 'number'. */
		format?: ChartFormat
		/** The chart's height in px. Default: 220. */
		height?: number
		/** What the chart shows, for screen readers (default: the series names). */
		label?: string
		/** A threshold or goal: a dashed line at `value` with `label` at its right end ("Pause at 5%"). The axis always reaches it. */
		reference?: { value: number; label: string }
		/** Start the axis at 0. Off, the axis hugs the data and labels its middle too, so a small change on a large total shows. Default: true. */
		zero?: boolean
		/** Where the axis starts (or lower, if a value is below it); the top and the middle tick are round steps above it. */
		min?: number
	} = $props()

	const focus = chartFocus()
	const id = chartId()
	let width = $state(0)
	let at = $state<number | null>(null)

	const isCompare = (i: number) => compare && i === series.length - 1
	const colorOf = (i: number) => (isCompare(i) ? 'var(--parasol-chart-compare)' : seriesColor(i, series[i].color))
	// What a ChartCard's Legend left showing; the axis fits only these.
	const shown = $derived(shownSeries(series, focus, colorOf))
	const scale = $derived(axisRange(shown.flatMap((s) => s.values), { reference: reference?.value, zero, min }))
	shareTable(focus, () => seriesTable('Label', labels, shown, format, titles))
	const titleOf = (i: number) => titles?.[i] ?? labels[i]
	const pl = $derived(Math.max(...scale.ticks.map((t) => tickValue(t, format).length)) * 7.2 + 10)
	const pt = 8
	const pb = 22
	const iw = $derived(Math.max(1, width - pl - 6))
	const ih = $derived(height - pt - pb)
	const n = $derived(labels.length)
	const x = (i: number) => pl + (n < 2 ? iw / 2 : (i / (n - 1)) * iw)
	const y = (v: number) => pt + ih - ((v - scale.min) / (scale.max - scale.min || 1)) * ih
	// The fill runs down to 0, or to the axis's bottom when it starts above 0.
	const floor = $derived(y(Math.min(Math.max(0, scale.min), scale.max)))
	const every = $derived(Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70)))))

	function show(i: number | null) {
		at = i
		focus?.set(i == null ? null : shown[0].values[i], i == null ? null : titleOf(i))
	}
	/** The tooltip's rows at point i: a value per line. */
	const rowsAt = (i: number): ChartTooltipRow[] => shown.map((s) => ({ name: s.name, color: s.color, value: formatValue(s.values[i], format) }))
	// What a screen reader hears when ← → steps to a point.
	let said = $state('')
	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect()
		const i = Math.round(((e.clientX - r.left - pl) / iw) * (n - 1))
		show(Math.max(0, Math.min(n - 1, i)))
	}
	function key(e: KeyboardEvent) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
		e.preventDefault()
		show(Math.max(0, Math.min(n - 1, (at ?? (e.key === 'ArrowLeft' ? n : -1)) + (e.key === 'ArrowLeft' ? -1 : 1))))
		said = markText(titleOf(at!), rowsAt(at!))
	}
</script>

<div class="parasol-chart" bind:clientWidth={width}>
	{#if width}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a chart is an image you can step through with ← →) -->
		<svg
			{width}
			{height}
			role="img"
			tabindex="0"
			aria-label={label ?? `Line chart: ${shown.map((s) => s.name).join(', ')}, ${labels[0]} to ${labels[n - 1]}${reference ? `, ${reference.label}` : ''}`}
			onpointermove={move}
			onpointerleave={() => show(null)}
			onkeydown={key}
			onblur={() => {
				show(null)
				said = ''
			}}
		>
			<defs>
				<linearGradient {id} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color={shown[0]?.color} stop-opacity="0.34" />
					<stop offset="1" stop-color={shown[0]?.color} stop-opacity="0" />
				</linearGradient>
			</defs>
			{#each scale.ticks as t, k (t)}
				<!-- 0 and the top; the middle too when the axis doesn't start at 0. -->
				{#if k === 0 || k === scale.ticks.length - 1 || scale.min !== 0}
					<text class="parasol-chart-tick" x={pl - 8} y={y(t) + 3.5} text-anchor="end">{tickValue(t, format)}</text>
				{/if}
			{/each}
			<line class="parasol-chart-base" x1={pl} x2={pl + iw} y1={Math.round(floor) + 0.5} y2={Math.round(floor) + 0.5} />
			{#each labels as l, i (i)}
				{#if i % every === 0}<text class="parasol-chart-tick" x={x(i)} y={height - 6} text-anchor={i === 0 ? 'start' : 'middle'}>{l}</text>{/if}
			{/each}
			{#if fill && shown[0] && !isCompare(shown[0].index)}
				<path d="{linePath(shown[0].values.map((v, i) => [x(i), y(v)]))}L{x(n - 1)},{floor}L{x(0)},{floor}Z" fill="url(#{id})" />
			{/if}
			{#if reference}
				<line class="parasol-chart-reference" x1={pl} x2={pl + iw} y1={Math.round(y(reference.value)) + 0.5} y2={Math.round(y(reference.value)) + 0.5} />
			{/if}
			{#each [...shown].reverse() as s (s.index)}
				<path
					class="parasol-chart-line"
					class:dashed={isCompare(s.index)}
					d={linePath(s.values.map((v, i) => [x(i), y(v)]))}
					stroke={s.color}
					stroke-width={isCompare(s.index) ? 1.5 : STYLE.line}
				/>
			{/each}
			{#if reference}
				<text class="parasol-chart-reference-label" x={pl + iw} y={Math.round(y(reference.value)) - 4.5} text-anchor="end">{reference.label}</text>
			{/if}
			{#if at != null}
				<line class="parasol-chart-crosshair" x1={x(at)} x2={x(at)} y1={pt} y2={pt + ih} />
				{#each shown as s (s.index)}
					<circle class="parasol-chart-dot" cx={x(at)} cy={y(s.values[at])} r="4" fill={s.color} />
				{/each}
			{/if}
		</svg>
		{#if at != null}
			<ChartTooltip
				x={x(at)}
				y={Math.min(...shown.map((s) => y(s.values[at!])))}
				{width}
				title={titleOf(at)}
				rows={rowsAt(at)}
			/>
		{/if}
	{/if}
	<span class="sr-only" aria-live="polite">{said}</span>
</div>
