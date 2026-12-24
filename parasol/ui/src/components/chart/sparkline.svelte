<!--
  A small line with no axes, for a trend beside a number (a KpiRow tile, a table cell). The line is
  2 px with a soft gradient under it and a dot on the last value. Decorative by default; pass
  `label` when it's the only place the trend shows. Search words: sparkline, mini chart, trend line.

    <Sparkline values={[4, 6, 5, 8, 9, 12]} />
-->
<script lang="ts">
	import { chartId, linePath, seriesColor, STYLE } from './chart-scale.svelte.js'
	import './chart.css'

	let {
		values,
		color,
		height = 32,
		fill = true,
		label,
	}: {
		/** The values, oldest first; the last one gets a dot. */
		values: number[]
		/** Defaults to the first series color. */
		color?: string
		/** The line's height in px; it fills the width. Default: 32. */
		height?: number
		/** Draws a soft gradient under the line. Default: true. */
		fill?: boolean
		/** Describe the trend for screen readers; without it the line is hidden from them. */
		label?: string
	} = $props()

	const id = chartId()
	let width = $state(0)
	const c = $derived(seriesColor(0, color))
	const lo = $derived(Math.min(...values))
	const hi = $derived(Math.max(...values))
	const pad = 3
	const pts = $derived(
		values.map((v, i) => [pad + (values.length < 2 ? 0 : (i / (values.length - 1)) * (width - pad * 2)), pad + (height - pad * 2) * (1 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)))] as [number, number]),
	)
</script>

<div class="parasol-chart parasol-sparkline" bind:clientWidth={width} style:height="{height}px">
	{#if width && values.length}
		<svg {width} {height} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
			{#if fill}
				<defs>
					<linearGradient {id} x1="0" y1="0" x2="0" y2="1">
						<stop offset="0" stop-color={c} stop-opacity="0.3" />
						<stop offset="1" stop-color={c} stop-opacity="0" />
					</linearGradient>
				</defs>
				<path d="{linePath(pts)}L{pts[pts.length - 1][0]},{height}L{pts[0][0]},{height}Z" fill="url(#{id})" />
			{/if}
			<path class="parasol-chart-line" d={linePath(pts)} stroke={c} stroke-width={STYLE.line} />
			<circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.5" fill={c} />
		</svg>
	{/if}
</div>
