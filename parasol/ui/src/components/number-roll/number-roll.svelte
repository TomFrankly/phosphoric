<!--
  A number whose digits roll to their new value when it changes (flourish 9, `number-roll`): each
  digit is a column of 0–9 that slides to its place, so 12 → 13 rolls only the last digit, and a
  digit that wasn't there (9 → 10) fades in. Use it for counts that change while you look: a
  sidebar row's count, a group's, a toolbar button's.

    <NumberRoll value={count} />
    <NumberRoll value={total} format={(n) => n.toLocaleString(undefined, { style: 'percent' })} />

  - The text is the formatted number as one run (copy, find and screen readers get "1,204", not
    "1 , 2 0 4"), clear and laid over the rolling places, which are CSS only and hidden from
    assistive tech.
  - Digits are tabular, so the width only changes when the number of digits does.
  - Transform and opacity only (design rule 12), as a CSS transition, so a change mid-roll turns
    it around. Reduced motion: the tokens are 0ms, the digits just change. With the flourish off
    it is the plain text.
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import { flourishOn } from '../../flourish/flag.svelte'

	let {
		value,
		format = (n: number) => n.toLocaleString(),
		class: className,
	}: {
		/** The number shown; when it changes, its digits roll to the new one. */
		value: number
		/** The number as text (default `toLocaleString()`). Its digits roll; anything else (`,`, `%`) is drawn as is. */
		format?: (n: number) => string
		/** Classes added to the number. */
		class?: string
	} = $props()

	const text = $derived(format(value))
	/** Each character with its place counted from the end, so the ones digit stays the ones digit. */
	const chars = $derived([...text].map((c, i, all) => ({ c, at: all.length - i, digit: c >= '0' && c <= '9' })))
	const rolls = $derived(flourishOn('number-roll'))

	// A place that turns up after the first draw (9 → 10) fades in; the first draw doesn't.
	let drawn = $state(false)
	$effect(() => {
		drawn = true
	})
	const enter = (el: HTMLElement) => {
		if (untrack(() => drawn)) el.classList.add('parasol-roll-enter')
	}
</script>

{#if rolls}
	<span class={['parasol-number-roll', className]} data-slot="number-roll"
		><span class="parasol-roll-read">{text}</span><span class="parasol-roll-places" aria-hidden="true">
			{#each chars as ch (ch.at)}
				{#if ch.digit}
					<span class="parasol-roll-digit" style:--parasol-roll-d={ch.c} data-c={ch.c} {@attach enter}></span>
				{:else}<span class="parasol-roll-char" data-c={ch.c} {@attach enter}></span>{/if}
			{/each}
		</span></span
	>
{:else}<span class={className} data-slot="number-roll">{text}</span>{/if}

<style>
	.parasol-number-roll {
		position: relative;
		display: inline-flex;
		font-variant-numeric: tabular-nums;
		white-space: pre;
	}
	.parasol-roll-places {
		display: inline-flex;
	}
	/* The number's one text run, laid exactly over the places drawn from it and clear, so a
	   selection or a find highlights where the digits show. */
	.parasol-roll-read {
		position: absolute;
		inset: 0;
		z-index: 1;
		color: transparent;
	}
	.parasol-roll-char::before {
		content: attr(data-c);
	}
	/* One place: its own digit, invisible, gives the size; the column of 0–9 over it slides so the
	   digit shows. */
	.parasol-roll-digit {
		position: relative;
		display: inline-block;
		overflow: clip;
	}
	.parasol-roll-digit::before {
		content: attr(data-c);
		opacity: 0;
	}
	.parasol-roll-digit::after {
		content: '0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9';
		position: absolute;
		inset-inline: 0;
		top: 0;
		text-align: center;
		white-space: pre;
		/* Ten lines tall: each step is a tenth of it. */
		translate: 0 calc(var(--parasol-roll-d) * -10%);
		transition: translate var(--parasol-duration-slow) var(--parasol-ease-in);
		pointer-events: none;
	}
	.parasol-number-roll :global(.parasol-roll-enter) {
		animation: parasol-roll-in var(--parasol-duration-slow) var(--parasol-ease-in);
	}
	@keyframes parasol-roll-in {
		from {
			opacity: 0;
		}
	}
</style>
