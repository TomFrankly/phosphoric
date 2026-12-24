<!--
  One bar split into parts of a whole (plans, devices, storage), with 2 px gaps between segments,
  rounded outer ends, and a key under it with each part's share. Pointing at a segment shows its
  value. A compact donut for a card or a table row. Search words: share bar, stacked bar,
  proportion bar, split bar, 100% bar, composition.

    <ShareBar parts={[{ name: 'Pro', value: 412 }, { name: 'Team', value: 188 }, { name: 'Free', value: 1290 }]} />
-->
<script lang="ts">
	import { chartFocus, formatValue, partsTable, seriesColor, shareTable, type ChartFormat, type ChartPart } from './chart-scale.svelte.js'
	import ChartTooltip from './chart-tooltip.svelte'
	import './chart.css'

	let {
		parts,
		format = 'number',
		height = 10,
		key = true,
		label,
	}: {
		/** The segments, left to right: each a `name`, a `value` and an optional `color`. */
		parts: ChartPart[]
		/** How values read: 'number', 'compact' (1.2K), 'currency', 'percent', 'duration' (seconds as 3m 12s) or your own function. Default: 'number'. */
		format?: ChartFormat
		/** The bar's thickness in px. */
		height?: number
		/** The key under the bar. */
		key?: boolean
		/** What the bar shows, for screen readers (default: each part's name and share). */
		label?: string
	} = $props()

	const focus = chartFocus()
	shareTable(focus, () => partsTable(parts, format))
	let width = $state(0)
	let at = $state<number | null>(null)
	const total = $derived(parts.reduce((t, p) => t + p.value, 0))
	const share = (v: number) => (total ? (v / total) * 100 : 0)
	const segs = $derived.by(() => {
		const shown = parts.map((p, i) => ({ ...p, i })).filter((p) => p.value > 0)
		const room = width - 2 * Math.max(0, shown.length - 1)
		let x = 0
		return shown.map((p) => {
			const w = total ? (p.value / total) * room : 0
			const s = { i: p.i, x, w }
			x += w + 2
			return s
		})
	})
	/** Round only the bar's outer ends. */
	const ends = (k: number, n: number) => {
		const l = k === 0 ? '4px' : '0'
		const r = k === n - 1 ? '4px' : '0'
		return `${l} ${r} ${r} ${l}`
	}
	function show(i: number | null) {
		at = i
		focus?.set(i == null ? null : parts[i].value, i == null ? null : parts[i].name)
	}
</script>

<div class="parasol-chart parasol-share-bar" class:parasol-chart-dim={at != null}>
	<div
		class="parasol-share-track"
		style:height="{height}px"
		bind:clientWidth={width}
		role="img"
		aria-label={label ?? parts.map((p) => `${p.name} ${share(p.value).toFixed(0)}%`).join(', ')}
		onpointerleave={() => show(null)}
	>
		{#each segs as s, k (s.i)}
			<span
				class="parasol-chart-mark"
				class:on={at === s.i}
				style:left="{s.x}px"
				style:width="{s.w}px"
				style:background={seriesColor(s.i, parts[s.i].color)}
				style:border-radius={ends(k, segs.length)}
				onpointerenter={() => show(s.i)}
				role="presentation"
			></span>
		{/each}
		{#if at != null}
			{@const s = segs.find((g) => g.i === at)}
			{#if s}
				<ChartTooltip x={s.x + s.w / 2} y={0} {width} title={parts[at].name} rows={[{ name: 'Share', value: `${share(parts[at].value).toFixed(1)}%` }, { name: 'Value', value: formatValue(parts[at].value, format) }]} />
			{/if}
		{/if}
	</div>
	{#if key}
		<ul class="parasol-share-key">
			{#each parts as p, i (p.name)}
				<li><i style:background={seriesColor(i, p.color)}></i>{p.name} <b>{share(p.value).toFixed(0)}%</b></li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.parasol-share-track {
		position: relative;
	}
	.parasol-share-track > span {
		position: absolute;
		top: 0;
		bottom: 0;
	}
	.parasol-share-key {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.875rem;
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
		font-size: var(--parasol-type-label, 0.75rem);
		color: var(--muted-foreground);
	}
	.parasol-share-key li {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	.parasol-share-key i {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 2px;
	}
	.parasol-share-key b {
		font-weight: 500;
		color: var(--foreground);
	}
</style>
