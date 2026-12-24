<!--
  A chart's big number. It formats with units ($7,462, 1.2K, 3m 12s), counts up from zero when it
  first shows (not under reduced motion), and inside a ChartCard it shows the focused mark's value
  while one is focused. A number the format shortened or rounded (1.3M, $1.2M) shows every digit
  in a tooltip on hover. Search words: KPI, big number, headline, stat, total, count up, exact value.

    <Metric value={7462} format="currency" />
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { exactValue, formatValue, reducedMotion, chartFocus, type ChartFormat } from './chart-scale.svelte.js'

	let {
		value,
		format = 'number',
		size = 'md',
		follow = true,
	}: {
		/** The number shown; it counts up to it when it first shows. */
		value: number
		/** How values read: 'number', 'compact' (1.2K), 'currency', 'percent', 'duration' (seconds as 3m 12s) or your own function. Default: 'number'. */
		format?: ChartFormat
		/** The number's size: `sm` for a KpiRow tile or a smaller card. Default: 'md'. */
		size?: 'sm' | 'md'
		/** Show a ChartCard's focused mark instead (default on). */
		follow?: boolean
	} = $props()

	const focus = chartFocus()
	let shown = $state(reducedMotion() ? untrack(() => value) : 0)

	$effect(() => {
		const to = value
		if (reducedMotion()) {
			shown = to
			return
		}
		const from = untrack(() => shown)
		const start = performance.now()
		let frame = requestAnimationFrame(function step(now) {
			// A frame's time can be a little before `start` (a background tab): never count below `from`.
			const t = Math.min(1, Math.max(0, (now - start) / 700))
			shown = from + (to - from) * (1 - (1 - t) ** 3)
			if (t < 1) frame = requestAnimationFrame(step)
		})
		return () => cancelAnimationFrame(frame)
	})

	const focused = $derived(follow && focus?.value != null ? focus.value : null)
	// The tooltip reads the number being counted to, not the frame of the count-up.
	const target = $derived(focused ?? value)
	const exact = $derived(exactValue(target, format))
	const tip = $derived(exact === formatValue(target, format) ? null : exact)
</script>

<span class="parasol-metric" data-size={size} aria-live="off" {@attach shellTooltip(tip)}>{formatValue(focused ?? shown, format)}</span>

<style>
	.parasol-metric {
		font-size: var(--parasol-type-chart-number);
		line-height: 1.15;
		font-weight: 500;
		letter-spacing: -0.01em;
		color: var(--foreground);
		font-variant-numeric: tabular-nums;
	}
	.parasol-metric[data-size='sm'] {
		font-size: var(--parasol-type-title);
	}
</style>
