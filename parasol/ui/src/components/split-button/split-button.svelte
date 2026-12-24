<!--
  A split button: one action, and a chevron beside it that opens a menu of related ones (a
  Download with "Other formats"). The two halves read as one pill: the outer ends stay round, the
  joint is square, and a faint line in the button's own text colour (an outline button's border)
  divides them. Pressing the main half moves the whole pill.

    <SplitButton size="sm" onclick={download} menuLabel="Other formats">
      <ParasolIcon name="lucide:download" />Download
      {#snippet menu()}
        <DropdownMenu.Item onSelect={() => save('png')}>PNG</DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => save('svg')}>SVG</DropdownMenu.Item>
      {/snippet}
    </SplitButton>

  `menu` is DropdownMenu parts. Every other prop (`status`, `disabledReason`, `aria-label`, …)
  goes to the main half, as on Button. `disabled` turns off both halves.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { Button, type ButtonProps } from '../button'
	import * as DropdownMenu from '../dropdown-menu'
	import ParasolIcon from '../../icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { cn } from '../../utils.js'

	type Size = 'default' | 'xs' | 'sm' | 'lg'
	let {
		variant = 'default',
		size = 'default',
		menu,
		menuLabel = 'More options',
		align = 'end',
		menuClass,
		open = $bindable(false),
		class: className,
		disabled,
		children,
		'data-testid': testid,
		...rest
	}: Omit<ButtonProps, 'size' | 'variant' | 'href'> & {
		/** The button's style, as Button's. Default: 'default'. */
		variant?: 'default' | 'secondary' | 'outline' | 'destructive'
		/** The button's size, as Button's. Default: 'default'. */
		size?: Size
		/** The menu's items: DropdownMenu parts. */
		menu: Snippet
		/** The chevron's name and tooltip ("Other formats"). */
		menuLabel?: string
		/** Which edge of the button the menu lines up with. Default: 'end'. */
		align?: 'start' | 'center' | 'end'
		/** Classes added to the menu. */
		menuClass?: string
		/** Whether the menu is open. */
		open?: boolean
		/** Test id on the pill; its parts get it with `-main`, `-menu` and `-content` after it. */
		'data-testid'?: string
	} = $props()

	/** The chevron half: the main half's height, a little narrower than square. */
	const chevron: Record<Size, { size: ButtonProps['size']; class: string }> = {
		xs: { size: 'icon-xs', class: 'w-5.5' },
		sm: { size: 'icon-sm', class: 'w-6.5' },
		default: { size: 'icon', class: 'w-7' },
		lg: { size: 'icon-lg', class: 'w-8' },
	}
	const half = $derived(chevron[size])
</script>

<div class={cn('parasol-split-button', className)} role="group" data-slot="split-button" data-variant={variant} data-testid={testid}>
	<Button
		{...rest}
		{variant}
		{size}
		{disabled}
		class={cn('relative rounded-e-none focus-visible:z-10 active:not-aria-[haspopup]:not-[[aria-pressed]]:translate-y-0', variant !== 'outline' && 'border-e-0')}
		data-split="main"
		data-testid={testid ? `${testid}-main` : undefined}>
		{@render children?.()}
	</Button>
	<DropdownMenu.Root bind:open>
		<DropdownMenu.Trigger {disabled}>
			{#snippet child({ props })}
				<Button
					{...props}
					{variant}
					size={half.size}
					class={cn(half.class, 'relative rounded-s-none pe-0.5 focus-visible:z-10', variant === 'outline' ? '-ms-px' : 'border-s-0')}
					aria-label={menuLabel}
					data-split="menu"
					data-testid={testid ? `${testid}-menu` : undefined}
					{@attach shellTooltip(menuLabel)}>
					<ParasolIcon name="lucide:chevron-down" />
				</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content {align} class={cn('min-w-40', menuClass)} data-testid={testid ? `${testid}-content` : undefined}>
			{@render menu()}
		</DropdownMenu.Content>
	</DropdownMenu.Root>
</div>

<style>
	.parasol-split-button {
		display: inline-flex;
		flex-shrink: 0;
		align-items: stretch;
		transition: translate var(--parasol-duration-fast) ease;
	}
	/* The main half's press moves the whole pill, so the joint never steps. */
	.parasol-split-button:has(> :global([data-split='main']:active:not([aria-disabled='true'], :disabled))) {
		translate: 0 1px;
	}
	/* The divider on filled halves: a 1px inset shadow, which snaps to the pixel grid like an
	   outline button's border (an absolutely placed line lands on half pixels and blurs to two),
	   in a faint tint of the half's own text colour. */
	.parasol-split-button:not([data-variant='outline']) > :global([data-split='menu']) {
		box-shadow: inset 1px 0 0 color-mix(in oklab, currentColor 10%, transparent);
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-split-button {
			transition: none;
		}
	}
</style>
