<!--
  A radar chart: a handful of measures on spokes around a centre, one shape per series, for
  comparing profiles (a creature's stats, a plan's features, skill scores). Rings at a quarter steps
  stand in for gridlines; each shape is a soft fill under a 2 px line. Pointing at a spoke shows
  every series' value on it. Keep it to 3–8 measures on the same scale. Search words: radar, spider
  chart, web chart, polar, stats, profile.

    <RadarChart axes={['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed']} series={[{ name: 'Sparky', values: [35, 55, 40, 50, 50, 90] }]} max={150} />
-->
<script lang="ts">
	import { axisMax, chartFocus, formatValue, seriesTable, shareTable, shownSeries, STYLE, type ChartFormat, type ChartSeries } from './chart-scale.svelte.js'
	import ChartTooltip from './chart-tooltip.svelte'
	import './chart.css'

	let {
		axes,
		series,
		max,
		format = 'number',
		size = 240,
		label,
	}: {
		/** The measures, one per spoke, clockwise from the top. */
		axes: string[]
		/** The shapes: each a `name`, one value per axis and an optional `color`. */
		series: ChartSeries[]
		/** The value at the outer ring (default: the largest value). */
		max?: number
		/** How values read: 'number', 'compact' (1.2K), 'currency', 'percent', 'duration' (seconds as 3m 12s) or your own function. Default: 'number'. */
		format?: ChartFormat
		/** The chart's height in px; it centers in the width. */
		size?: number
		/** What the chart shows, for screen readers (default: a summary of its values). */
		label?: string
	} = $props()

	const focus = chartFocus()
	let width = $state(0)
	let at = $state<number | null>(null)
	// What a ChartCard's Legend left showing; the outer ring fits only these.
	const shown = $derived(shownSeries(series, focus))
	shareTable(focus, () => seriesTable('', axes, shown, format))
	const top = $derived(max ?? axisMax(shown.flatMap((s) => s.values)))
	const n = $derived(axes.length)
	const R = $derived(Math.max(20, Math.min(size / 2 - 22, width / 2 - 56)))
	const c = $derived([width / 2, size / 2])
	const ang = (i: number) => (i / n) * Math.PI * 2
	const pt = (i: number, v: number) => [c[0] + (v / top) * R * Math.sin(ang(i)), c[1] - (v / top) * R * Math.cos(ang(i))]
	const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).map((q) => q.toFixed(1)).join(',')).join(' ')

	function show(i: number | null) {
		at = i
		focus?.set(i == null ? null : (shown[0]?.values[i] ?? null), i == null ? null : axes[i])
	}
	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect()
		const dx = e.clientX - r.left - c[0]
		const dy = e.clientY - r.top - c[1]
		if (Math.hypot(dx, dy) > R + 24) return show(null)
		const a = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2)
		show(Math.round(a / ((Math.PI * 2) / n)) % n)
	}
	function key(e: KeyboardEvent) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
		e.preventDefault()
		show(((at ?? (e.key === 'ArrowLeft' ? 0 : -1)) + (e.key === 'ArrowLeft' ? -1 : 1) + n) % n)
	}
</script>

<div class="parasol-chart" bind:clientWidth={width}>
	{#if width}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a chart is an image you can step through with ← →) -->
		<svg
			{width}
			height={size}
			role="img"
			tabindex="0"
			aria-label={label ?? `Radar chart of ${axes.join(', ')}: ${shown.map((s) => s.name).join(', ')}`}
			onpointermove={move}
			onpointerleave={() => show(null)}
			onkeydown={key}
			onblur={() => show(null)}
		>
			{#each [0.25, 0.5, 0.75, 1] as f (f)}
				<polygon points={poly(axes.map(() => top * f))} fill="none" stroke={f === 1 ? 'var(--parasol-chart-baseline)' : 'var(--parasol-chart-grid)'} />
			{/each}
			{#each axes as a, i (i)}
				{@const [ex, ey] = pt(i, top)}
				{@const [lx, ly] = pt(i, top * 1.13)}
				<line x1={c[0]} y1={c[1]} x2={ex} y2={ey} stroke={at === i ? 'var(--parasol-chart-baseline)' : 'var(--parasol-chart-grid)'} />
				<text
					class="parasol-chart-tick"
					x={lx}
					y={ly + 3.5}
					text-anchor={Math.abs(lx - c[0]) < 4 ? 'middle' : lx > c[0] ? 'start' : 'end'}
					font-weight={at === i ? 600 : 400}>{a}</text
				>
			{/each}
			{#each shown as s (s.index)}
				<polygon points={poly(s.values)} fill={s.color} fill-opacity="0.18" stroke={s.color} stroke-width={STYLE.line} stroke-linejoin="round" />
				{#if at != null}
					{@const [dx, dy] = pt(at, s.values[at] ?? 0)}
					<circle class="parasol-chart-dot" cx={dx} cy={dy} r="4" fill={s.color} />
				{/if}
			{/each}
		</svg>
		{#if at != null}
			{@const [tx, ty] = pt(at, Math.max(...shown.map((s) => s.values[at!] ?? 0)))}
			<ChartTooltip x={tx} y={ty} {width} title={axes[at]} rows={shown.map((s) => ({ name: s.name, color: s.color, value: formatValue(s.values[at!] ?? 0, format) }))} />
		{/if}
	{/if}
</div>
