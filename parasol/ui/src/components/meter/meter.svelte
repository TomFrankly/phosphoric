<!--
  A meter: one bar for a value in a known range (a quota, a score, a level). role="meter" with its
  value and range, so a screen reader hears "84 of 255". The fill is a hue's solid
  (@parasolui/tokens/hues), the track the muted fill. It grows from the start when the value changes;
  with reduced motion it just sets. Search words: progress, bar, stat, quota, usage.

    <Meter value={84} max={100} label="Storage" hue="blue" />

  For a labelled list of them (usage by kind, scores) use MeterList.
-->
<script lang="ts">
	import type { Hue } from '@parasolui/tokens/hues'
	import { hueVar } from '../../css-value'

	let {
		value,
		min = 0,
		max = 100,
		label,
		hue = 'blue',
		valueText,
	}: {
		/** The value the bar fills to. */
		value: number
		/** The empty end of the range. Default: 0. */
		min?: number
		/** The full end of the range. Default: 100. */
		max?: number
		/** The accessible name (MeterList passes the row's label). */
		label: string
		/** The bar's color. Default: 'blue'. */
		hue?: Hue
		/** What a screen reader says for the value (default "value of max"). */
		valueText?: string
	} = $props()

	const share = $derived(Math.max(0, Math.min(1, (value - min) / (max - min || 1))))
</script>

<span
	class="parasol-meter"
	role="meter"
	aria-label={label}
	aria-valuenow={value}
	aria-valuemin={min}
	aria-valuemax={max}
	aria-valuetext={valueText ?? `${value} of ${max}`}
	style:--meter-fill={hueVar(hue)}
>
	<span class="parasol-meter-fill" style:transform="scaleX({share})"></span>
</span>

<style>
	.parasol-meter {
		position: relative;
		display: block;
		/* Fills a row's width; in a column it keeps its height (a bare flex: 1 made it 0 tall there,
		   its height becoming the flex basis) and stretches across instead. */
		flex: 1 0 auto;
		min-width: 3rem;
		height: 0.375rem;
		max-height: 0.375rem;
		border-radius: var(--parasol-radius-full);
		background: var(--muted);
		overflow: hidden;
	}
	.parasol-meter-fill {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: var(--meter-fill);
		transform-origin: left center;
		transition: transform var(--parasol-duration-base) var(--parasol-ease-standard);
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-meter-fill {
			transition: none;
		}
	}
</style>
