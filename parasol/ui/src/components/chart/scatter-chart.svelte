<!--
  A scatter chart: one dot per item on two measures (price and usage, time and score), each series
  in its colour with a 2 px ring in the card colour so overlapping dots stay apart. Dot `size` can
  carry a third measure. Pointing at a dot shows its label and both values. Search words: scatter
  plot, bubble chart, correlation, XY chart, dot plot.

    <ScatterChart xLabel="Sessions" yLabel="Conversion" series={[{ name: 'Pages', points }]} />
-->
<script lang="ts">
	import { axisMax, chartFocus, shareTable, formatValue, seriesColor, ticks, tickValue, type ChartFormat, type ChartPoint } from './chart-scale.svelte.js'
	import ChartTooltip from './chart-tooltip.svelte'
	import './chart.css'

	let {
		series,
		xLabel = 'x',
		yLabel = 'y',
		xFormat = 'number',
		yFormat = 'number',
		height = 240,
		label,
	}: {
		/** The series: each a `name`, its `points` (`x`, `y`, and optional `label` and dot `size`) and an optional `color`. */
		series: { name: string; points: ChartPoint[]; color?: string }[]
		/** The x measure's name, under the x axis and in tooltips. Default: 'x'. */
		xLabel?: string
		/** The y measure's name, in tooltips and the table. Default: 'y'. */
		yLabel?: string
		/** How x values read: 'number', 'compact', 'currency', 'percent', 'duration' or your own function. Default: 'number'. */
		xFormat?: ChartFormat
		/** How y values read: 'number', 'compact', 'currency', 'percent', 'duration' or your own function. Default: 'number'. */
		yFormat?: ChartFormat
		/** The chart's height in px. Default: 240. */
		height?: number
		/** What the chart shows, for screen readers (default: a summary of its values). */
		label?: string
	} = $props()

	const focus = chartFocus()
	let width = $state(0)
	let at = $state<[number, number] | null>(null)
	// A ChartCard's Legend can hide a series: its points go, and the axes fit the rest.
	const on = $derived.by(() => {
		const hidden = focus?.hidden ?? []
		const keep = series.map((s) => !hidden.includes(s.name))
		return keep.some(Boolean) ? keep : series.map(() => true)
	})
	const all = $derived(series.flatMap((s, k) => (on[k] ? s.points : [])))
	shareTable(focus, () => ({
		head: ['Point', xLabel, yLabel],
		rows: series.flatMap((s, k) => (on[k] ? s.points.map((p) => [p.label ?? s.name, formatValue(p.x, xFormat), formatValue(p.y, yFormat)]) : [])),
	}))
	const xs = $derived(ticks(axisMax(all.map((p) => p.x)), 2))
	const ys = $derived(ticks(axisMax(all.map((p) => p.y)), 2))
	const pl = $derived(Math.max(...ys.ticks.map((t) => tickValue(t, yFormat).length)) * 7.2 + 10)
	const pt = 10
	const pb = 22
	const iw = $derived(Math.max(1, width - pl - 10))
	const ih = $derived(height - pt - pb)
	const x = (v: number) => pl + (v / xs.top) * iw
	const y = (v: number) => pt + ih - (v / ys.top) * ih
	const r = (p: ChartPoint) => (p.size ? 4 + Math.sqrt(p.size) : 5)

	function show(p: [number, number] | null) {
		at = p
		const pt = p ? series[p[0]].points[p[1]] : null
		focus?.set(pt ? pt.y : null, pt ? (pt.label ?? series[p![0]].name) : null)
	}
	const order = $derived(series.flatMap((s, k) => (on[k] ? s.points.map((_, i) => [k, i] as [number, number]) : [])))
	function key(e: KeyboardEvent) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
		e.preventDefault()
		const cur = at ? order.findIndex(([k, i]) => k === at![0] && i === at![1]) : -1
		const d = e.key === 'ArrowLeft' ? -1 : 1
		show(order[(cur + d + order.length) % order.length])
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
			aria-label={label ?? `Scatter chart of ${yLabel} against ${xLabel}: ${series.filter((_, k) => on[k]).map((s) => s.name).join(', ')}`}
			onpointerleave={() => show(null)}
			onkeydown={key}
			onblur={() => show(null)}
		>
			<text class="parasol-chart-tick" x={pl - 8} y={y(0) + 3.5} text-anchor="end">{tickValue(0, yFormat)}</text>
			<text class="parasol-chart-tick" x={pl - 8} y={y(ys.top) + 3.5} text-anchor="end">{tickValue(ys.top, yFormat)}</text>
			<text class="parasol-chart-tick" x={pl} y={height - 6}>{tickValue(0, xFormat)}</text>
			<text class="parasol-chart-tick" x={pl + iw / 2} y={height - 6} text-anchor="middle">{xLabel}</text>
			<text class="parasol-chart-tick" x={pl + iw} y={height - 6} text-anchor="end">{tickValue(xs.top, xFormat)}</text>
			<line class="parasol-chart-base" x1={pl} x2={pl + iw} y1={pt + ih + 0.5} y2={pt + ih + 0.5} />
			{#each series as s, k (k)}
				{#if on[k]}
					{#each s.points as p, i (i)}
						<circle
							class="parasol-chart-dot"
							cx={x(p.x)}
							cy={y(p.y)}
							r={at && at[0] === k && at[1] === i ? r(p) + 2 : r(p)}
							fill={seriesColor(k, s.color)}
							fill-opacity={at && !(at[0] === k && at[1] === i) ? 0.45 : 1}
							onpointerenter={() => show([k, i])}
							role="presentation"
						/>
					{/each}
				{/if}
			{/each}
		</svg>
		{#if at}
			{@const p = series[at[0]].points[at[1]]}
			<ChartTooltip
				x={x(p.x)}
				y={y(p.y) - r(p)}
				{width}
				title={p.label ?? series[at[0]].name}
				rows={[
					{ name: xLabel, value: formatValue(p.x, xFormat) },
					{ name: yLabel, value: formatValue(p.y, yFormat), color: seriesColor(at[0], series[at[0]].color) },
				]}
			/>
		{/if}
	{/if}
</div>
