<!--
  Labelled meters in a grid, label | value | bar: every bar the same length and the values in one
  tabular column. An optional total row closes the list. Each row's hue can follow its value
  (`hueOf`), so low and high read at a glance; give the numbers too, colour is never the only
  signal.

    <MeterList items={usage} max={100} hueOf={(v) => (v > 90 ? 'red' : 'green')} total="Total" label="Storage by kind" />
-->
<script lang="ts" module>
	import type { Hue } from '@parasolui/tokens/hues'

	export type MeterItem = { key: string; label: string; value: number }

	/**
	 * A hue by how high a value is in its range, so a weak and a strong value read apart (with the
	 * number beside it): under 20% red, 32% orange, 40% yellow, 51% green, above that teal.
	 */
	export function gradedHue(value: number, max: number): Hue {
		const share = value / (max || 1)
		if (share < 0.2) return 'red'
		if (share < 0.32) return 'orange'
		if (share < 0.4) return 'yellow'
		if (share < 0.51) return 'green'
		return 'teal'
	}

	/**
	 * A hue by how full something is that you don't want full (a context window, a disk, a quota):
	 * green while there's plenty of room, yellow from 60%, red from 85%. The reverse of gradedHue.
	 */
	export function usageHue(value: number, max: number): Hue {
		const share = value / (max || 1)
		if (share < 0.6) return 'green'
		if (share < 0.85) return 'yellow'
		return 'red'
	}
</script>

<script lang="ts">
	import Meter from './meter.svelte'

	let {
		items,
		max = 100,
		hue = 'blue',
		hueOf,
		graded = false,
		total,
		label,
	}: {
		/** The rows: each a `key`, a `label` and a `value`. */
		items: MeterItem[]
		/** Every bar's full value. Default: 100. */
		max?: number
		/** The bars' color. Default: 'blue'. */
		hue?: Hue
		/** A hue per value; wins over `hue`. */
		hueOf?: (value: number) => Hue
		/** Color each bar by how high it is in the range (`gradedHue`); `hueOf` still wins. */
		graded?: boolean
		/** The total row's label; without it there is no total. */
		total?: string
		/** The list's accessible name. */
		label?: string
	} = $props()

	const sum = $derived(items.reduce((n, i) => n + i.value, 0))
</script>

<dl class="parasol-meters" aria-label={label}>
	{#each items as item (item.key)}
		<div class="parasol-meters-row">
			<dt>{item.label}</dt>
			<dd>
				<span class="parasol-meters-value">{item.value}</span>
				<Meter value={item.value} {max} label={item.label} hue={hueOf?.(item.value) ?? (graded ? gradedHue(item.value, max) : hue)} />
			</dd>
		</div>
	{/each}
	{#if total}
		<div class="parasol-meters-row parasol-meters-total">
			<dt>{total}</dt>
			<dd><span class="parasol-meters-value">{sum}</span></dd>
		</div>
	{/if}
</dl>

<style>
	.parasol-meters {
		display: grid;
		grid-template-columns: max-content 2.25rem 1fr;
		column-gap: var(--parasol-gap);
		row-gap: 0.125rem;
		margin: 0;
	}
	.parasol-meters-row {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		align-items: center;
		/* One row height with DetailFields, so label / value rows and meter rows share a pitch (rule 46). */
		min-height: var(--parasol-row-h);
	}
	dt {
		color: var(--muted-foreground);
	}
	dd {
		display: contents;
	}
	.parasol-meters-value {
		text-align: end;
		font-variant-numeric: tabular-nums;
		color: var(--foreground);
	}
	.parasol-meters-total {
		margin-top: 0.375rem;
		box-shadow: inset 0 1px 0 var(--border);
	}
	.parasol-meters-total dt,
	.parasol-meters-total .parasol-meters-value {
		color: var(--foreground-strong);
		font-weight: 600;
	}
</style>
