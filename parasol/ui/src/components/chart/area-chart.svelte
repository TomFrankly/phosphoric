<!--
  A stacked area chart: how a whole splits into parts over the same labels, each series stacked on
  the ones before it, each band a soft gradient with a 2 px line on top. Pointing at it, or ← →
  with it focused, shows a crosshair and a tooltip with every part and the total; a ChartCard's
  number follows the total. A `reference` draws a threshold or goal for the total as a dashed line
named at its right end; `zero={false}` (or a `min`) starts the axis near the totals instead of at
0, with a middle tick. `titles` gives each point a full name ("Dec 2026") for the tooltip, the
table and screen readers, while `labels` stay short on the axis. Search words: stacked area, area graph, composition over time, share,
threshold, reference line, goal line.

    <AreaChart labels={months} series={[{ name: 'Organic', values: a }, { name: 'Paid', values: b }]} />

  For one or two lines to compare use LineChart; for exact counts per bucket, BarChart.
-->
<script lang="ts">
	import { axisRange, chartFocus, chartId, formatValue, linePath, seriesTable, shareTable, shownSeries, STYLE, tickValue, markText, type ChartFormat, type ChartSeries, type ChartTooltipRow } from './chart-scale.svelte.js'
	import ChartTooltip from './chart-tooltip.svelte'
	import './chart.css'

	let {
		labels,
		titles,
		series,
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
		/** The parts, stacked in order: each a `name`, one value per label and an optional `color`. */
		series: ChartSeries[]
		/** How values read: 'number', 'compact' (1.2K), 'currency', 'percent', 'duration' (seconds as 3m 12s) or your own function. Default: 'number'. */
		format?: ChartFormat
		/** The chart's height in px. Default: 220. */
		height?: number
		/** What the chart shows, for screen readers (default: the series names). */
		label?: string
		/** A threshold or goal for the total: a dashed line at `value` with `label` at its right end. The axis always reaches it. */
		reference?: { value: number; label: string }
		/** Start the axis at 0. Off, the axis hugs the totals and labels its middle too. Default: true. */
		zero?: boolean
		/** Where the axis starts (or lower, if a total is below it); the top and the middle tick are round steps above it. */
		min?: number
	} = $props()

	const focus = chartFocus()
	const id = chartId()
	let width = $state(0)
	let at = $state<number | null>(null)

	const n = $derived(labels.length)
	// What a ChartCard's Legend left showing; the stack and the axis are only these.
	const shown = $derived(shownSeries(series, focus))
	shareTable(focus, () => seriesTable('Label', labels, shown, format, titles))
	const titleOf = (i: number) => titles?.[i] ?? labels[i]
	/** Running totals: stack[s][i] is the top of series s at label i. */
	const stack = $derived.by(() => {
		const out: number[][] = []
		shown.forEach((s, k) => out.push(labels.map((_, i) => (k ? out[k - 1][i] : 0) + (s.values[i] ?? 0))))
		return out
	})
	const totals = $derived(stack[stack.length - 1] ?? [])
	// Off zero, the axis fits the totals; the lowest band's own values don't set it.
	const scale = $derived(axisRange(totals, { reference: reference?.value, zero, min }))
	const pl = $derived(Math.max(...scale.ticks.map((t) => tickValue(t, format).length)) * 7.2 + 10)
	const pt = 8
	const pb = 22
	const iw = $derived(Math.max(1, width - pl - 6))
	const ih = $derived(height - pt - pb)
	const x = (i: number) => pl + (n < 2 ? iw / 2 : (i / (n - 1)) * iw)
	// Clamped to the plot: on an axis that starts above 0 the lowest band runs off its bottom.
	const y = (v: number) => pt + ih - Math.min(1, Math.max(0, (v - scale.min) / (scale.max - scale.min || 1))) * ih
	const every = $derived(Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70)))))

	function band(k: number) {
		const top = stack[k].map((v, i) => [x(i), y(v)] as [number, number])
		const bottom = labels.map((_, i) => [x(i), y(k ? stack[k - 1][i] : 0)] as [number, number]).reverse()
		return `${linePath(top)}${bottom.map(([a, b]) => `L${a.toFixed(1)},${b.toFixed(1)}`).join('')}Z`
	}
	function show(i: number | null) {
		at = i
		focus?.set(i == null ? null : totals[i], i == null ? null : titleOf(i))
	}
	/** The tooltip's rows at point i: the top band first, as drawn, then the total. */
	const rowsAt = (i: number): ChartTooltipRow[] => [
		...shown.map((s) => ({ name: s.name, color: s.color, value: formatValue(s.values[i] ?? 0, format) })).reverse(),
		{ name: 'Total', value: formatValue(totals[i], format) },
	]
	// What a screen reader hears when ← → steps to a point.
	let said = $state('')
	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect()
		show(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - pl) / iw) * (n - 1)))))
	}
	function key(e: KeyboardEvent) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
		e.preventDefault()
		const d = e.key === 'ArrowLeft' ? -1 : 1
		show(Math.max(0, Math.min(n - 1, (at ?? (d < 0 ? n : -1)) + d)))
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
			aria-label={label ?? `Stacked area chart: ${shown.map((s) => s.name).join(', ')}, ${labels[0]} to ${labels[n - 1]}${reference ? `, ${reference.label}` : ''}`}
			onpointermove={move}
			onpointerleave={() => show(null)}
			onkeydown={key}
			onblur={() => {
				show(null)
				said = ''
			}}
		>
			<defs>
				{#each shown as s (s.index)}
					<linearGradient id="{id}-{s.index}" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0" stop-color={s.color} stop-opacity="0.42" />
						<stop offset="1" stop-color={s.color} stop-opacity="0.12" />
					</linearGradient>
				{/each}
			</defs>
			{#each scale.ticks as t, k (t)}
				<!-- 0 and the top; the middle too when the axis doesn't start at 0. -->
				{#if k === 0 || k === scale.ticks.length - 1 || scale.min !== 0}
					<text class="parasol-chart-tick" x={pl - 8} y={y(t) + 3.5} text-anchor="end">{tickValue(t, format)}</text>
				{/if}
			{/each}
			{#each labels as l, i (i)}
				{#if i % every === 0}<text class="parasol-chart-tick" x={x(i)} y={height - 6} text-anchor={i === 0 ? 'start' : 'middle'}>{l}</text>{/if}
			{/each}
			{#each shown as s, k (s.index)}
				<path d={band(k)} fill="url(#{id}-{s.index})" />
				<path class="parasol-chart-line" d={linePath(stack[k].map((v, i) => [x(i), y(v)]))} stroke={s.color} stroke-width={STYLE.line} />
			{/each}
			<line class="parasol-chart-base" x1={pl} x2={pl + iw} y1={pt + ih + 0.5} y2={pt + ih + 0.5} />
			{#if reference}
				<line class="parasol-chart-reference" x1={pl} x2={pl + iw} y1={Math.round(y(reference.value)) + 0.5} y2={Math.round(y(reference.value)) + 0.5} />
				<text class="parasol-chart-reference-label" x={pl + iw} y={Math.round(y(reference.value)) - 4.5} text-anchor="end">{reference.label}</text>
			{/if}
			{#if at != null}
				<line class="parasol-chart-crosshair" x1={x(at)} x2={x(at)} y1={pt} y2={pt + ih} />
				{#each shown as s, k (s.index)}
					<circle class="parasol-chart-dot" cx={x(at)} cy={y(stack[k][at])} r="4" fill={s.color} />
				{/each}
			{/if}
		</svg>
		{#if at != null}
			<ChartTooltip
				x={x(at)}
				y={y(totals[at])}
				{width}
				title={titleOf(at)}
				rows={rowsAt(at)}
			/>
		{/if}
	{/if}
	<span class="sr-only" aria-live="polite">{said}</span>
</div>
