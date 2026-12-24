<!--
  Previous / Next for a page opened from a list, with where it is ("3 of 48"): the one stepper
  every pane that shows a list's item uses (DetailPanel, @parasolui/views' ItemPage), so they look and
  read the same. The arrows point up and down: the list beside the page runs top to bottom,
  and ↑ ↓ step through it.

    <PrevNext position={formatOf(i + 1, rows.length)} onprev={i > 0 ? prev : undefined} onnext={…} />
-->
<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import { Button } from '../components/button'
	import { shellTooltip } from './shellTooltip.svelte'

	let {
		position,
		onprev,
		onnext,
		keys,
		testid = 'page',
	}: {
		/** Where the item is in its list, from formatOf: "3 of 48". */
		position?: string
		/** Step to the previous item; the button is disabled without it. */
		onprev?: () => void
		/** Step to the next item; the button is disabled without it. */
		onnext?: () => void
		/** The keys that also step, shown in the tooltips (['↑', '↓']). */
		keys?: [string, string]
		/** The buttons' test ids: `${testid}-prev`, `${testid}-next`. */
		testid?: string
	} = $props()
</script>

<div class="parasol-prev-next" data-testid="prev-next">
	<Button variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="Previous" disabled={!onprev} onclick={() => onprev?.()} data-testid="{testid}-prev" {@attach shellTooltip({ text: 'Previous', keys: keys?.[0] })}><ParasolIcon name="lucide:chevron-up" class="size-4" /></Button>
	<Button variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="Next" disabled={!onnext} onclick={() => onnext?.()} data-testid="{testid}-next" {@attach shellTooltip({ text: 'Next', keys: keys?.[1] })}><ParasolIcon name="lucide:chevron-down" class="size-4" /></Button>
	{#if position}<span class="parasol-prev-next-pos">{position}</span>{/if}
</div>

<style>
	.parasol-prev-next {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
	}
	.parasol-prev-next-pos {
		margin-inline: var(--parasol-space-1-5) var(--parasol-space-1);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
</style>
