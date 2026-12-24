<!--
  A change, "↑ 5.2%", in the up or down colour with an arrow for its direction, so colour is never
  the only signal (design rule 40). `better="down"` for a measure where less is good (errors,
  churn): a fall is then green. Sits beside a Metric in a ChartCard or a KpiRow. Search words:
  change, trend, badge delta, percent change, versus, up arrow, down arrow. A screen reader hears it
  as one phrase: the change with its sign, then `label` ("+5.2% vs previous period").

    <Delta value={5.2} />  <Delta value={-1.4} better="down" />
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'

	let {
		value,
		better = 'up',
		label = 'vs previous period',
	}: {
		/** The change in percent. */
		value: number
		/** Which way is good: `down` for a measure where less is better (errors, churn), so a fall shows green. Default: 'up'. */
		better?: 'up' | 'down'
		/** What it compares against, for screen readers. */
		label?: string
	} = $props()

	// The change as shown, to one decimal: −0.04 shows as 0% and is no change, with no arrow or sign.
	const shown = $derived(+value.toFixed(1) || 0)
	const good = $derived(shown === 0 ? null : (shown > 0) === (better === 'up'))
	const amount = $derived(`${Math.abs(shown)}%`)
	// The arrow stands for the sign on screen; screen readers still hear "+5.2%" / "−5.2%".
	const sign = $derived(shown > 0 ? '+' : shown < 0 ? '−' : '')
</script>

<!-- role="img": a plain span's aria-label isn't read, and its text alone would lose the sign and what it compares against. -->
<span class="parasol-delta" data-good={good} role="img" aria-label="{sign}{amount} {label}">
	{#if shown !== 0}<span class="parasol-delta-arrow" aria-hidden="true"><ParasolIcon name={shown > 0 ? 'lucide:arrow-up' : 'lucide:arrow-down'} /></span>{/if}{amount}
</span>

<style>
	.parasol-delta {
		display: inline-flex;
		align-items: center;
		gap: 0.125rem;
		padding: 0.0625rem 0.375rem;
		border-radius: calc(var(--radius) - 3px);
		font-size: var(--parasol-type-label, 0.75rem);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		color: var(--muted-foreground);
		background: var(--parasol-chart-track);
	}
	.parasol-delta-arrow {
		display: inline-flex;
		width: 0.75rem;
		height: 0.75rem;
		margin-inline-start: -0.0625rem;
		flex: none;
	}
	.parasol-delta[data-good='true'] {
		color: var(--parasol-delta-up);
		background: var(--parasol-delta-up-tint);
	}
	.parasol-delta[data-good='false'] {
		color: var(--parasol-delta-down);
		background: var(--parasol-delta-down-tint);
	}
</style>
