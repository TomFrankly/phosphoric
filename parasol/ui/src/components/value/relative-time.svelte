<!--
  A time as words relative to now ("Just now", "5 minutes ago", "Yesterday 4:12 PM"), kept current
  while it's on screen (flourish 62, live-time): one clock for the page works every shown time out
  again each 15 seconds, and when the words change the old ones fade out as the new ones fade in.
  Hovering shows the exact date and time. Use it for a date cell, a message's time, a history or
  audit list. A whole day (`YYYY-MM-DD`) reads "Today", "Yesterday", "In 3 days".

    <RelativeTime value={row.updatedAt} />
    <RelativeTime value="2026-11-20" />
-->
<script lang="ts">
	import type { ClassValue } from 'svelte/elements'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { exactTime, relativeClock, relativeMoment, relativeText, type RelativeInput } from './relative-time'

	let {
		value,
		class: className,
	}: {
		/** A Date, ms since 1970, an ISO timestamp, or a whole day `YYYY-MM-DD`. */
		value: RelativeInput
		/** Classes added to the `<time>` element. */
		class?: ClassValue
	} = $props()

	const text = $derived(relativeText(value, relativeClock.now))
	const exact = $derived(exactTime(value))
	const datetime = $derived.by(() => {
		const m = relativeMoment(value)
		if (!m) return undefined
		return m.day ? (value as string) : new Date(m.at).toISOString()
	})

	// The words it showed before, fading out over the new ones; gone when that ends (or after a
	// moment, where animations don't run).
	let before = ''
	let leaving = $state<{ text: string; id: number } | null>(null)
	let n = 0
	$effect.pre(() => {
		const next = text
		if (before && next !== before) leaving = { text: before, id: ++n }
		before = next
	})
	$effect(() => {
		if (!leaving) return
		const t = setTimeout(() => (leaving = null), 1000)
		return () => clearTimeout(t)
	})
</script>

{#if text}
	<time class={['parasol-rel', className]} {datetime} data-slot="relative-time" {@attach shellTooltip(exact)}>
		{#key text}<span class="parasol-rel-now" class:fresh={leaving}>{text}</span>{/key}
		{#if leaving}{#key leaving.id}<span class="parasol-rel-old" aria-hidden="true" onanimationend={() => (leaving = null)}>{leaving.text}</span>{/key}{/if}
	</time>
{/if}

<style>
	.parasol-rel {
		display: inline-grid;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.parasol-rel > span {
		grid-area: 1 / 1;
	}
	.parasol-rel-now.fresh {
		animation: parasol-rel-in var(--parasol-duration-base) var(--parasol-ease-standard) both;
	}
	.parasol-rel-old {
		animation: parasol-rel-out var(--parasol-duration-base) var(--parasol-ease-standard) both;
		pointer-events: none;
	}
	@keyframes parasol-rel-in {
		from {
			opacity: 0;
		}
	}
	@keyframes parasol-rel-out {
		to {
			opacity: 0;
		}
	}
</style>
