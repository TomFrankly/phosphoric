<!--
  A grid of the categorical hues (@parasolui/tokens/hues) to pick one from: a label's, a tag's or a
  choice option's colour. Each swatch is the hue's solid on its tint; the picked one has a check.
  It is a radio group with one Tab stop: the arrows move across the grid, Home and End go to the
  ends, Enter or Space picks. Put it in a Popover or a menu's content.

    <HuePicker label="Colour of Urgent" value={hue} onchange={(h) => (hue = h)} />
-->
<script lang="ts">
	import { HUES, type Hue } from '@parasolui/tokens/hues'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'

	let {
		value = null,
		onchange,
		label = 'Color',
		hues = HUES,
		columns = 6,
	}: {
		/** The chosen hue, checked; null for none. */
		value?: Hue | null
		/** Called with the hue picked. */
		onchange: (hue: Hue) => void
		/** The group's accessible name. */
		label?: string
		/** The hues on offer, in order; all of them when left out. */
		hues?: readonly Hue[]
		/** Swatches per row (6): 9 lays the 18 hues out in two rows, for a wide, short place. */
		columns?: number
	} = $props()
	const COLUMNS = $derived(Math.max(1, Math.round(columns)))

	let root = $state<HTMLElement>()
	const name = (h: string) => h[0].toUpperCase() + h.slice(1)
	/** The one Tab stop: the picked hue, else the first. */
	const stop = $derived(value && hues.includes(value) ? value : hues[0])

	function onkeydown(e: KeyboardEvent) {
		const at = hues.indexOf((e.target as HTMLElement).dataset.hue as Hue)
		if (at < 0) return
		const to = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowDown' ? at + COLUMNS : e.key === 'ArrowUp' ? at - COLUMNS : e.key === 'Home' ? 0 : e.key === 'End' ? hues.length - 1 : -1
		if (to < 0 || to >= hues.length || to === at) return
		e.preventDefault()
		root?.querySelector<HTMLElement>(`[data-hue="${hues[to]}"]`)?.focus()
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_interactive_supports_focus (the swatches take the focus and the keys; this moves between them) -->
<div bind:this={root} class="parasol-hue-picker" role="radiogroup" aria-label={label} style:--columns={COLUMNS} {onkeydown}>
	{#each hues as h (h)}
		<button type="button" class="parasol-hue-swatch" role="radio" aria-checked={value === h} aria-label={name(h)} tabindex={h === stop ? 0 : -1} data-hue={h} style:--swatch="var(--parasol-hue-{h})" style:--swatch-tint="var(--parasol-hue-{h}-tint)" onclick={() => onchange(h)} {@attach shellTooltip(name(h))}>
			{#if value === h}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>{/if}
		</button>
	{/each}
</div>

<style>
	.parasol-hue-picker {
		display: grid;
		grid-template-columns: repeat(var(--columns), var(--parasol-control-h-sm));
		gap: var(--parasol-space-1);
	}
	.parasol-hue-swatch {
		display: grid;
		place-items: center;
		width: var(--parasol-control-h-sm);
		height: var(--parasol-control-h-sm);
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: var(--swatch);
	}
	/* The dot is the hue; the tile behind it lights on hover and stays lit for the picked one. */
	.parasol-hue-swatch::before {
		content: '';
		grid-area: 1 / 1;
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		border-radius: var(--parasol-radius-full);
		background: var(--swatch);
	}
	.parasol-hue-swatch:hover,
	.parasol-hue-swatch[aria-checked='true'] {
		background: var(--swatch-tint);
	}
	.parasol-hue-swatch svg {
		grid-area: 1 / 1;
		z-index: 1;
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		color: var(--background);
	}
</style>
