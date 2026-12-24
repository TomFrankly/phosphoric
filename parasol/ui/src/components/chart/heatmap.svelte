<!--
  A grid of cells shaded by value: activity by weekday and hour, or by day across weeks. One hue,
  light to dark (the first series colour mixed into the card), with a Less–More key. Pointing at a
  cell, or the arrow keys with the grid focused, shows its value. Search words: heatmap, calendar
  heatmap, activity grid, contributions, punch card, matrix.

    <Heatmap rows={['Mon', 'Tue', …]} columns={hours} values={grid} />

  `values[r][c]` is row r, column c.
-->
<script lang="ts">
	import { axisMax, chartFocus, formatValue, seriesColor, shareTable, type ChartFormat } from './chart-scale.svelte.js'
	import ChartTooltip from './chart-tooltip.svelte'
	import './chart.css'

	let {
		rows,
		columns,
		values,
		format = 'number',
		color,
		steps = 5,
		cell = 0,
		label,
	}: {
		/** The row labels, down the left (weekdays). */
		rows: string[]
		/** The column labels, along the bottom (hours, weeks). */
		columns: string[]
		/** The cells' values: `values[r][c]` is row r, column c. */
		values: number[][]
		/** How values read: 'number', 'compact' (1.2K), 'currency', 'percent', 'duration' (seconds as 3m 12s) or your own function. Default: 'number'. */
		format?: ChartFormat
		/** The hue (default: the first series color). */
		color?: string
		/** How many shades. */
		steps?: number
		/** A fixed cell size in px; 0 fits the width. */
		cell?: number
		/** What the chart shows, for screen readers (default: a summary of its values). */
		label?: string
	} = $props()

	const focus = chartFocus()
	shareTable(focus, () => ({ head: ['', ...columns], rows: rows.map((r, i) => [r, ...columns.map((_, j) => formatValue(values[i]?.[j] ?? 0, format))]) }))
	let width = $state(0)
	let at = $state<[number, number] | null>(null)
	const gap = 2
	const pl = $derived(Math.max(...rows.map((r) => r.length)) * 7.2 + 8)
	const nc = $derived(columns.length)
	const size = $derived(cell || Math.max(6, Math.min(28, (width - pl - gap * (nc - 1)) / Math.max(1, nc))))
	const height = $derived(rows.length * (size + gap) + 18)
	const max = $derived(axisMax(values.flat()))
	const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * steps)))
	const shade = (l: number) => (l === 0 ? 'var(--parasol-chart-track)' : `color-mix(in oklab, ${seriesColor(0, color)} ${Math.round(12 + (l / steps) * 88)}%, var(--card, var(--background)))`)
	const cx = (c: number) => pl + c * (size + gap)
	const cy = (r: number) => r * (size + gap)
	const every = $derived(Math.max(1, Math.ceil(36 / (size + gap))))

	function show(p: [number, number] | null) {
		at = p
		focus?.set(p ? values[p[0]][p[1]] : null, p ? `${rows[p[0]]} ${columns[p[1]]}` : null)
	}
	function key(e: KeyboardEvent) {
		const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]
		if (!d) return
		e.preventDefault()
		const [r, c] = at ?? [0, d[1] < 0 ? nc : -1]
		show([Math.max(0, Math.min(rows.length - 1, r + d[0])), Math.max(0, Math.min(nc - 1, c + d[1]))])
	}
</script>

<div class="parasol-chart" bind:clientWidth={width}>
	{#if width}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a chart is an image you can step through with ← →) -->
		<svg
			width={cell ? pl + nc * (size + gap) : width}
			{height}
			role="img"
			tabindex="0"
			aria-label={label ?? `Heatmap of ${rows.length} rows by ${nc} columns, highest ${formatValue(max, format)}`}
			onpointerleave={() => show(null)}
			onkeydown={key}
			onblur={() => show(null)}
		>
			{#each rows as r, ri (ri)}
				<text class="parasol-chart-tick" x={pl - 8} y={cy(ri) + size / 2 + 3.5} text-anchor="end">{r}</text>
				{#each columns as _, ci (ci)}
					<rect
						x={cx(ci)}
						y={cy(ri)}
						width={size}
						height={size}
						rx={Math.min(4, size / 4)}
						fill={shade(level(values[ri]?.[ci] ?? 0))}
						stroke={at && at[0] === ri && at[1] === ci ? 'var(--foreground)' : 'none'}
						stroke-width="1.5"
						onpointerenter={() => show([ri, ci])}
						role="presentation"
					/>
				{/each}
			{/each}
			{#each columns as c, ci (ci)}
				{#if ci % every === 0}<text class="parasol-chart-tick" x={cx(ci) + size / 2} y={height - 4} text-anchor="middle">{c}</text>{/if}
			{/each}
		</svg>
		{#if at}
			<ChartTooltip x={cx(at[1]) + size / 2} y={cy(at[0])} {width} title="{rows[at[0]]} · {columns[at[1]]}" rows={[{ name: 'Value', value: formatValue(values[at[0]][at[1]] ?? 0, format) }]} />
		{/if}
		<div class="parasol-heat-key" aria-hidden="true">
			Less
			{#each Array.from({ length: steps + 1 }, (_, l) => l) as l (l)}<i style:background={shade(l)}></i>{/each}
			More
		</div>
	{/if}
</div>

<style>
	.parasol-heat-key {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 3px;
		margin-top: 0.375rem;
		font-size: var(--parasol-type-label, 0.75rem);
		color: var(--muted-foreground);
	}
	.parasol-heat-key i {
		width: 0.625rem;
		height: 0.625rem;
		border-radius: 2px;
	}
	.parasol-heat-key i:first-of-type {
		margin-left: 0.25rem;
	}
	.parasol-heat-key i:last-of-type {
		margin-right: 0.25rem;
	}
</style>
