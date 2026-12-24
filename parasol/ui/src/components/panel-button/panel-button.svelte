<!--
  A quiet toolbar button that opens a panel in a popover: Filter, Sort, Properties and the like.
  It shows an icon, a label and, when its panel holds something (three filters, one sort), a count;
  with a count above zero the button takes the primary text colour. A panel that is on or off
  rather than counted (a view's Group) passes `active` instead: the colour without a number. Use it for a toolbar's tools
  that each open a small panel of settings; for a plain action use a Button, for a list of
  commands a DropdownMenu.

  In a narrow toolbar pass `labels="hide"`: the label goes and the icon and count stay, so the
  toolbar never wraps to a second line. The tooltip and the accessible name are always the label:
  the label's text names the button (visually hidden when `labels="hide"`, never an aria-label, so
  the name never disagrees with the count drawn beside the icon: axe label-content-name-mismatch),
  and the count is left
  out of the name and given as its description ("3 active", `countText`), so a speech user saying
  the label they see matches the name.
  To keep one panel open at a time, bind each button's `open` to the same piece of state.

    <PanelButton icon="lucide:list-filter" label="Filter" count={filters.length} bind:open class="w-96">
      …the panel…
    </PanelButton>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import * as Popover from '../popover/index.js'
	import { Button, type ButtonProps } from '../button/index.js'
	import ParasolIcon from '../../icon.svelte'
	import { NumberRoll } from '../number-roll/index.js'
	import type { IconName } from '../../icons'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'

	let {
		icon,
		label,
		count = 0,
		active = false,
		activeText = 'On',
		open = $bindable(false),
		labels = 'show',
		countText = (n: number) => `${n} active`,
		class: className = 'w-80',
		align = 'start',
		keys,
		children,
		...rest
	}: Omit<ButtonProps, 'class' | 'children' | 'variant' | 'size' | 'look' | 'href' | 'ref'> & {
		/** The icon drawn before the label, and alone when `labels="hide"`. */
		icon: IconName
		/** The button's text, its tooltip and its accessible name. */
		label: string
		/** How many things the panel holds (filters, sorts, hidden properties); shown when above zero. */
		count?: number
		/** The panel is in use though there's nothing to count (Group by a property): the primary color, no number. */
		active?: boolean
		/** `active` in words, the button's description for assistive tech: "On" by default. */
		activeText?: string
		/** Whether the panel is open. Bind it to open the panel from elsewhere, or to keep one open at a time. */
		open?: boolean
		/** `'hide'` drops the label and keeps the icon and count: for a narrow toolbar. */
		labels?: 'show' | 'hide'
		/** The count in words, the button's description for assistive tech: "3 active" by default. */
		countText?: (count: number) => string
		/** Classes for the popover, mainly its width (`w-72`, `w-96`). */
		class?: string
		/** Which edge of the button the popover lines up with. */
		align?: 'start' | 'center' | 'end'
		/** The key that opens it ("F"), shown in its tooltip and given to assistive tech. */
		keys?: string
		/** The panel. It fills the popover edge to edge, so it brings its own padding. */
		children: Snippet
		/** Goes on the button; the popover gets the same id with `-content` after it. */
		'data-testid'?: string
	} = $props()

	const testid = $derived(rest['data-testid'])
	const countId = `parasol-panel-count-${Math.random().toString(36).slice(2, 8)}`
	const on = $derived(count > 0 || active)
	const described = $derived(count > 0 ? countText(count) : active ? activeText : '')
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button {...props} {...rest} variant="ghost" size="sm" class={['text-muted-foreground gap-1.5 px-2 font-normal', on && 'text-primary hover:text-primary']} aria-describedby={described ? countId : undefined} aria-keyshortcuts={keys} {@attach shellTooltip({ text: label, keys })}>
				<ParasolIcon name={icon} class="size-4 shrink-0" />
				<span class={labels === 'show' ? undefined : 'sr-only'}>{label}</span>
				{#if count > 0}<span class="parasol-panel-button-count" aria-hidden="true"><NumberRoll value={count} /></span>{/if}
			</Button>
			{#if described}<span id={countId} hidden>{described}</span>{/if}
		{/snippet}
	</Popover.Trigger>
	<Popover.Content {align} class={['p-0', className]} data-testid={testid ? `${testid}-content` : undefined}>
		{@render children()}
	</Popover.Content>
</Popover.Root>

<style>
	.parasol-panel-button-count {
		min-width: var(--parasol-space-4);
		padding: 0 var(--parasol-space-1);
		border-radius: var(--parasol-radius-full);
		background: color-mix(in oklab, var(--primary) 14%, transparent);
		font-size: var(--parasol-type-caption);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
</style>
