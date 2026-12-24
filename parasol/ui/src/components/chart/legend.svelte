<!--
  Series keys for a chart: a colour key and a name each, in series order. Every chart with two or
  more series has one, so a series is never told apart by colour alone. ChartCard draws it from
  `legend`; use it alone under a chart of your own. Inside a ChartCard each key is also a button
  that hides or shows its series (the chart rescales to what is left; the last one shown stays),
  like a legend in Google Sheets or Figma's charts; the keys are one Tab stop, ← → between them.
  `toggle={false}` keeps it a plain key. Search words: key, series, chart legend, hide series,
  show series, filter series.

    <Legend items={[{ name: 'This period' }, { name: 'Previous period', color: 'var(--parasol-chart-compare)' }]} />
-->
<script lang="ts">
	import { rovingToolbar } from '../../roving-toolbar'
	import { chartFocus, seriesColor } from './chart-scale.svelte.js'

	let {
		items,
		toggle = true,
	}: {
		/** One per series, named as the series is: a key hides the series with its name. */
		items: { name: string; color?: string }[]
		/** Inside a ChartCard, the keys hide and show their series (default on). */
		toggle?: boolean
	} = $props()

	const card = chartFocus()
	const live = $derived(toggle && !!card && items.length > 1)
	const names = $derived(items.map((it) => it.name))
	const off = (name: string) => !!card?.hidden.includes(name)
</script>

{#if live && card}
	<div class="parasol-legend" role="toolbar" aria-label="Legend" {@attach rovingToolbar()}>
		{#each items as it, i (it.name)}
			<button type="button" class="parasol-legend-key" aria-pressed={!off(it.name)} onclick={() => card.toggle(it.name, names)}>
				<i style:--key={seriesColor(i, it.color)}></i>{it.name}
			</button>
		{/each}
	</div>
{:else}
	<ul class="parasol-legend" aria-label="Legend">
		{#each items as it, i (it.name)}
			<li><i style:--key={seriesColor(i, it.color)}></i>{it.name}</li>
		{/each}
	</ul>
{/if}

<style>
	.parasol-legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.875rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--parasol-type-label, 0.75rem);
		color: var(--muted-foreground);
	}
	.parasol-legend li,
	.parasol-legend-key {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	.parasol-legend i {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 2px;
		background: var(--key);
	}
	/* The keys keep the plain legend's spacing: the hover tint reaches out past the text. */
	.parasol-legend[role='toolbar'] {
		gap: 0.25rem 0.375rem;
		margin-inline: -0.25rem;
	}
	.parasol-legend-key {
		padding: 0.125rem 0.25rem;
		border: 0;
		border-radius: calc(var(--radius) - 4px);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		transition: color var(--parasol-duration-fast, 120ms) ease;
	}
	/* Both states take the hover tint: neither is a fill (shown and hidden differ by the key and the
	   text colour), so there is no selected fill for hover to paint over (rule 6). */
	@media (hover: hover) {
		.parasol-legend-key[aria-pressed]:hover {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
	}
	.parasol-legend-key:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: 1px;
	}
	/* Hidden: a hollow key and faint name, as in Google Sheets. */
	.parasol-legend-key[aria-pressed='false'] {
		color: var(--disabled-foreground, var(--muted-foreground));
	}
	.parasol-legend-key[aria-pressed='false'] i {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--key);
		opacity: 0.6;
	}
</style>
