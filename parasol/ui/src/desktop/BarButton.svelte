<!--
  A button for a fitting bar (rule 58): an icon and a label that steps down with the bar
  it sits in (PageHeader's actions, ListToolbar, or any bar that calls provideBarStep). At the
  bar's `short` step it shows `short` if it has one; at `icons` it shows only its icon, and its
  label becomes its accessible name and tooltip. A `primary` button keeps its label one step
  longer (until the bar's switcher has become a menu). Outside a bar it is a plain labelled button.
  Inside Large density (`data-parasol-density="large"`, flourish 88) every BarButton keeps its label as
  a primary one does, `labels="hide"` included, so the toolbar reads as words, not just icons.
  With `keys` its tooltip shows the shortcut as key caps after the label (rule 16), whether or not
  the label shows, as SidebarItem's `title={{ text, keys }}` and PrevNext's `keys` do.

    <PageHeader title="Billing">
      {#snippet actions()}
        <BarButton icon="lucide:download" label="Download invoices" short="Download" />
        <BarButton icon="lucide:sparkles" label="Upgrade" variant="default" primary />
        <BarButton icon="lucide:pencil" label="Rename" keys="F2" />
      {/snippet}
    </PageHeader>
-->
<script lang="ts">
	import { Button, type ButtonProps, type ButtonVariant } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import type { IconName } from '../icons'
	import { shellTooltip } from './shellTooltip.svelte'
	import { BAR_STEP, barStep, watchLargeDensity } from './barStep'

	let {
		icon,
		label,
		short,
		variant = 'ghost',
		primary = false,
		labels,
		keys,
		ref = $bindable(null),
		class: cls = '',
		...rest
	}: Omit<ButtonProps, 'children' | 'size' | 'variant' | 'ref' | 'href' | 'look'> & {
		/** The icon, shown at every step; alone once the bar is down to icons. */
		icon: IconName
		/** What it does: its text, and its name and tooltip once it is icon-only. */
		label: string
		/** A shorter label for the bar's `short` step (the full one shows as the tooltip). */
		short?: string
		/** The Button variant. Default: 'ghost'. */
		variant?: ButtonVariant
		/** The bar's main action: it keeps its label until the bar's last step. */
		primary?: boolean
		/** Set to override the bar: `hide` is always icon-only, `show` always labeled. */
		labels?: 'show' | 'hide'
		/** Its shortcut, shown as key caps in its tooltip after the label: 'R', '⌘⇧F', ['⌘', 'K']. */
		keys?: string | readonly string[]
		/** The button element. Bindable. */
		ref?: HTMLButtonElement | null
		/** Classes added to the button. */
		class?: string
	} = $props()

	// Large density: the kit Button's heights are fixed, so a BarButton takes the density's control height there.
	const LARGE_SIZE = 'in-[[data-parasol-density=large]]:h-(--parasol-control-h-sm)'
	const LARGE_WIDTH = 'in-[[data-parasol-density=large]]:w-(--parasol-control-h-sm)'
	const step = barStep()
	let large = $state(false)
	// Large density: labels stay until the bar's last step, as a primary button's do, even where the app said `hide`.
	const iconOnly = $derived(labels === 'show' ? false : labels === 'hide' && !large ? true : step() >= (primary || large ? BAR_STEP.menu : BAR_STEP.icons))
	const text = $derived(short && step() >= BAR_STEP.short ? short : label)
</script>

<Button
	bind:ref
	{variant}
	size={iconOnly ? 'icon-sm' : 'sm'}
	class="shrink-0 gap-1.5 {LARGE_SIZE} {iconOnly ? LARGE_WIDTH : ''} {variant === 'ghost' ? 'font-normal' : ''} {cls}"
	aria-label={iconOnly ? label : undefined}
	data-icon-only={iconOnly || undefined}
	{@attach (node: HTMLElement) => watchLargeDensity(node, (v) => (large = v))}
	{@attach shellTooltip(keys ? { text: label, keys } : iconOnly || text !== label ? label : undefined)}
	{...rest}
>
	<ParasolIcon name={icon} class="size-4" />
	{#if !iconOnly}<span>{text}</span>{/if}
</Button>
