<!--
  A donut: parts of one whole, with the total in the middle and a list beside it (name, value,
  share). Slices are split by 2 px gaps and start at the top. Pointing at a slice or a row, or
  ← → with the chart focused, lifts it, shows its value in the middle and tells a ChartCard. Keep
  it to six parts or fewer; past that, fold the rest into "Other" or use BarList. Search words:
  donut, pie chart, ring, share, breakdown, composition.

    <DonutChart parts={[{ name: 'Desktop', value: 6120 }, { name: 'Mobile', value: 3840 }]} />
-->
<script lang="ts">
	import { arc, chartFocus, formatValue, partsTable, seriesColor, shareTable, type ChartFormat, type ChartPart } from './chart-scale.svelte.js'
	import './chart.css'

	let {
		parts,
		format = 'number',
		size = 148,
		centerLabel = 'Total',
		list = true,
		label,
	}: {
		/** The slices, clockwise from the top: each a `name`, a `value` and an optional `color`. */
		parts: ChartPart[]
		/** How values read: 'number', 'compact' (1.2K), 'currency', 'percent', 'duration' (seconds as 3m 12s) or your own function. Default: 'number'. */
		format?: ChartFormat
		/** The ring's diameter in px. */
		size?: number
		/** The word under the middle number. */
		centerLabel?: string
		/** The list of parts beside the ring. */
		list?: boolean
		/** What the chart shows, for screen readers (default: a summary of its values). */
		label?: string
	} = $props()

	const focus = chartFocus()
	shareTable(focus, () => partsTable(parts, format))
	let at = $state<number | null>(null)
	const total = $derived(parts.reduce((t, p) => t + p.value, 0))
	const share = (v: number) => (total ? (v / total) * 100 : 0)
	const r1 = $derived(size / 2)
	const r0 = $derived(size / 2 - Math.max(12, size * 0.13))
	/** Slice angles with a 2 px gap at the outer edge. */
	const slices = $derived.by(() => {
		let a = 0
		const gap = parts.filter((p) => p.value > 0).length > 1 ? 2 / r1 : 0
		return parts.map((p) => {
			const a0 = a
			a += total ? (p.value / total) * Math.PI * 2 : 0
			return { a0: a0 + gap / 2, a1: Math.max(a0 + gap / 2, a - gap / 2) }
		})
	})

	function show(i: number | null) {
		at = i
		focus?.set(i == null ? null : parts[i].value, i == null ? null : parts[i].name)
	}
	function key(e: KeyboardEvent) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
		e.preventDefault()
		const n = parts.length
		show(((at ?? (e.key === 'ArrowLeft' ? 0 : -1)) + (e.key === 'ArrowLeft' ? -1 : 1) + n) % n)
	}
</script>

<div class="parasol-chart parasol-donut" class:parasol-chart-dim={at != null} onpointerleave={() => show(null)} role="presentation">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a chart is an image you can step through with ← →) -->
	<svg
		width={size}
		height={size}
		role="img"
		tabindex="0"
		aria-label={label ?? `Donut chart: ${parts.map((p) => `${p.name} ${formatValue(p.value, format)}`).join(', ')}`}
		onkeydown={key}
		onblur={() => show(null)}
	>
		{#each parts as p, i (p.name)}
			{#if slices[i].a1 > slices[i].a0}
				<path
					class="parasol-chart-mark"
					class:on={at === i}
					d={arc(r1, r1, at === i ? r0 - 2 : r0, r1, slices[i].a0, slices[i].a1)}
					fill={seriesColor(i, p.color)}
					onpointerenter={() => show(i)}
					role="presentation"
				/>
			{/if}
		{/each}
		<text class="parasol-donut-num" x={r1} y={r1 + 2} text-anchor="middle">{formatValue(at == null ? total : parts[at].value, format, true)}</text>
		<text class="parasol-chart-tick" x={r1} y={r1 + 18} text-anchor="middle">{at == null ? centerLabel : `${share(parts[at].value).toFixed(0)}%`}</text>
	</svg>
	{#if list}
		<ul class="parasol-donut-list">
			{#each parts as p, i (p.name)}
				<li class="parasol-chart-mark" class:on={at === i} onpointerenter={() => show(i)}>
					<i style:background={seriesColor(i, p.color)}></i>
					<span class="parasol-donut-name">{p.name}</span>
					<b>{formatValue(p.value, format)}</b>
					<span class="parasol-donut-pct">{share(p.value).toFixed(0)}%</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.parasol-donut {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem 1.5rem;
	}
	.parasol-donut svg {
		flex: none;
	}
	.parasol-donut-num {
		fill: var(--foreground);
		font-size: var(--parasol-type-title);
		font-weight: 500;
	}
	.parasol-donut-list {
		flex: 1 1 10rem;
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--parasol-type-body, 0.8125rem);
	}
	.parasol-donut-list li {
		display: grid;
		grid-template-columns: 0.5rem 1fr auto 2.5rem;
		align-items: center;
		gap: 0.5rem;
	}
	.parasol-donut-list i {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 2px;
	}
	.parasol-donut-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--foreground);
	}
	.parasol-donut-list b {
		font-weight: 500;
	}
	.parasol-donut-pct {
		text-align: end;
		color: var(--muted-foreground);
	}
</style>
