<!--
  A group's heading in a grouped list, a board column or a table: a chevron that folds the group,
  its name (a Tag in the group's hue when it has one, else plain text) and how many items it holds,
  as a bare number. One line: a long name ends in "…", with the full name in a tooltip.
  Use it wherever rows sit under a heading that folds; the caller owns the folded state. Buttons
  for the group (a "New" +, a menu) go in `actions`: right beside the count, outside the fold
  button, at its height (use `size="icon-sm"`, the same h-7 as the heading).

    <GroupHeader label="Planned" hue="blue" count={4} collapsed={folded} ontoggle={() => (folded = !folded)} />
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import type { HTMLButtonAttributes } from 'svelte/elements'
	import type { Hue } from '@parasolui/tokens/hues'
	import { Button } from '../button/index.js'
	import { Tag } from '../tag/index.js'
	import ParasolIcon from '../../icon.svelte'
	import { NumberRoll } from '../number-roll/index.js'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'

	/** A plain count's text, as NumberRoll writes it (toLocaleString), from one formatter for every heading. */
	const plain = new Intl.NumberFormat()

	let {
		label,
		hue,
		count,
		measure,
		collapsed = false,
		roll = true,
		ontoggle,
		testid,
		actions,
		...rest
	}: Pick<HTMLButtonAttributes, 'id' | 'disabled' | 'aria-label' | 'aria-controls'> & {
		/** Any `data-*` attribute lands on the button. */
		[key: `data-${string}`]: unknown
		/** The group's name. */
		label: string
		/** The group's hue: the name is drawn as a Tag in it. Plain text when left out. */
		hue?: Hue
		/** How many items the group holds, shown as the bare number; no count when left out. */
		count?: number
		/** A value worked out from the group's items ("Sum 15"), shown muted after the count. */
		measure?: string
		/** Whether the group is folded. */
		collapsed?: boolean
		/** Whether the count's digits roll when it changes (NumberRoll); false shows it plain, as for a heading off the screen. */
		roll?: boolean
		/** Called when the heading is pressed, to fold or unfold the group. */
		ontoggle: () => void
		/** The button's `data-testid` (a `data-testid` attribute works too). */
		testid?: string
		/** Buttons right beside the heading (icon-sm, the heading's height), outside the fold button. */
		actions?: Snippet
	} = $props()
</script>

{#snippet fold()}
	<!-- An open group isn't a pressed button: the kit's open (aria-expanded) fill is swapped for its hover fill.
	     A heading, not a button-shaped control: it doesn't dip or shrink when pressed (data-parasol-row-button). -->
	<Button variant="ghost" size="sm" class="parasol-group-fold min-w-0 max-w-full shrink gap-2 ps-1 pe-2 text-body aria-expanded:bg-transparent aria-expanded:hover:bg-(--parasol-tint-hover)" data-testid={testid} {...rest} data-parasol-row-button aria-expanded={!collapsed} onclick={ontoggle}>
		<ParasolIcon name="lucide:chevron-right" class="size-3.5 shrink-0 transition-transform {collapsed ? '' : 'rotate-90'}" />
		{#if hue}<Tag {hue} {label} size="sm" />{:else}<span class="parasol-group-label" {@attach shellTooltip({ text: label, truncated: true })}>{label}</span>{/if}
		{#if count !== undefined}<span class="parasol-group-count">{#if roll}{#key label}<NumberRoll value={count} />{/key}{:else}<span data-slot="number-roll">{plain.format(count)}</span>{/if}</span>{/if}
		{#if measure}<span class="parasol-group-measure">{measure}</span>{/if}
	</Button>
{/snippet}

{#if actions}
	<div class="parasol-group-header">
		{@render fold()}
		<span class="parasol-group-actions">{@render actions()}</span>
	</div>
{:else}
	{@render fold()}
{/if}

<style>
	.parasol-group-header {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
		min-width: 0;
	}
	/* The name is the only part that gives way; the chevron, count and measure keep their size. */
	:global(button.parasol-group-fold) > :global(*) {
		flex-shrink: 0;
	}
	:global(button.parasol-group-fold) > :global(.parasol-tag),
	.parasol-group-label {
		flex-shrink: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-group-actions {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
	}
	.parasol-group-measure {
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
		font-size: var(--parasol-type-label);
		font-weight: normal;
	}
	.parasol-group-count {
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
		font-size: var(--parasol-type-label);
	}
</style>
