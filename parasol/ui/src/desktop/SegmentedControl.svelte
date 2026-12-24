<!--
  A segmented switcher at desktop density, for switching what you're looking at in place (a
  view's layout, a page's tabs). A small setting (a size, a fit) is a dropdown instead (rule 83).
  Pick one of a few options. There is no track behind them (no switcher
  backgrounds): the chosen option is marked by its own tint-active fill, the rest get the hover
  fill. One look for every switcher in the kit: the kit Tabs and ToggleGroup paint the same way.
  It never wraps:
  give options short labels (the full text in `title`, shown as the kit tooltip) and, where room runs out, hide the labels
  with `labels="hide"` or a container query on `.parasol-seg-label`, so only the icons show.
  `kind="tabs"` makes it a tablist (it switches panes); otherwise it is a radio group. ← → move
  between options. `item` renders an option's inside in place of the icon and label (a count
  badge, or an app's own icon set). The chosen fill slides from the old option to the new one
  (the `sliding-tabs` flourish, the pill ToggleGroup and Tabs use: toggle-group/slide.ts).
  `collapsed` is its smallest form, for a bar with no room left (rule 58): one button showing
  the current choice's icon, which opens the choices as a menu.
  Inside a fitting bar (PageHeader's actions, ListToolbar, or a bar that calls provideBarStep) it
  steps down on its own: an option's `short` label at the bar's short step (the full one in
  its tooltip), icons only at its icons step, the menu at its menu step. `fit={false}` opts out.
  `variant="quiet"` is accepted for older callers; it is the only look now.
  `onreselect` runs on a click (or Enter or Space) on the option already chosen, which otherwise
  does nothing: a view's tabs open the view's menu from it. `optionProps` adds attributes to each
  option's button (its menu's aria-haspopup and aria-expanded, a right-click). An option's `count`
  follows its label (TabCount: muted, tabular figures; `null` while it isn't known yet holds two
  figures' room, so the option doesn't move when it arrives), is part of its name ("Inbox, 4"),
  goes with the labels when they hide (into the tooltip) and shows in the collapsed menu.

    <SegmentedControl bind:value={mode} label="Compare" options={[
      { value: 'sides', label: 'Before / after', icon: 'lucide:layout-grid' },
      { value: 'diff', label: 'Diff', icon: 'lucide:eye' },
    ]} />
-->
<script lang="ts" generics="T extends string">
	import { shellTooltip } from './shellTooltip.svelte'
	import type { Snippet } from 'svelte'
	import ParasolIcon from '../icon.svelte'
	import type { IconName } from '../icons'
	import { flourishOn } from '../flourish/flag.svelte'
	import { slidePill, SEGMENTED_PILL } from '../components/toggle-group/slide'
	import * as DropdownMenu from '../components/dropdown-menu'
	import { Button } from '../components/button'
	import { BAR_STEP, barStep } from './barStep'
	import TabCount from './TabCount.svelte'
	import { tabCount, tabCountName } from './tab-count'

	/**
	 * `short`: the label at a fitting bar's short step (the full one shows as the tooltip).
	 * `name`: the accessible name, where the option shows more than its label (a view tab's count:
	 * "Open, 2"); it holds the visible text in order. Default: the label with its `count`.
	 * `count`: a number after the label, or null while it isn't known yet (TabCount).
	 */
	type Option = { value: T; label: string; short?: string; name?: string; icon?: IconName; title?: string; disabled?: boolean; count?: number | null }

	let {
		value = $bindable(),
		options,
		label,
		kind = 'radio',
		labels = 'show',
		collapsed = false,
		fit = true,
		onchange,
		item,
		onreselect,
		optionProps,
		ref = $bindable(null),
		class: cls = '',
	}: {
		/** The chosen option's value. Bindable. */
		value: T
		/** The options, in order: each with a value, a label, and optionally a `short` label, an accessible `name` that says more than the label, an icon, a tooltip `title` and `disabled`. */
		options: Option[]
		/** The group's accessible name. */
		label: string
		/** `radio` picks a value (a radio group); `tabs` switches panes (a tablist). Default: 'radio'. */
		kind?: 'radio' | 'tabs'
		/** `hide` shows only the icons (each option keeps its label as its name). */
		labels?: 'show' | 'hide'
		/** One button showing the current choice, which opens the choices as a menu: the form for a bar with no room left. */
		collapsed?: boolean
		/** Steps down with the fitting bar it sits in (rule 58). */
		fit?: boolean
		/** Has no effect: `quiet` is the only look. @deprecated The only look (no track, the chosen option on a fill of its own); kept so older callers type-check. */
		variant?: 'quiet'
		/** Called after `value` changes, with the new value. */
		onchange?: (value: T) => void
		/** An option's inside, in place of its icon and label. */
		item?: Snippet<[Option, boolean]>
		/** A click, Enter or Space on the chosen option (a menu it opens), with its button. */
		onreselect?: (value: T, button: HTMLElement, event: MouseEvent) => void
		/** More attributes for an option's button, given the option and whether it's chosen. */
		optionProps?: (option: Option, on: boolean) => Record<string, unknown>
		/** The group's element (to measure it). */
		ref?: HTMLElement | null
		/** Classes added to the group (or to its menu button when collapsed). */
		class?: string
	} = $props()

	// The fitting bar's step, if it sits in one: labels, short labels, icons, then the menu.
	const bar = barStep()
	const at = $derived(fit ? bar() : 0)
	const hide = $derived(labels === 'hide' || at >= BAR_STEP.icons)
	const menu = $derived(collapsed || at >= BAR_STEP.menu)
	const shortOf = (o: Option) => (at >= BAR_STEP.short && o.short ? o.short : o.label)
	/** The option's tooltip: its own, or with the labels hidden (or shortened) its label, and its count. */
	const tipOf = (o: Option) => {
		if (o.title) return o.title
		const n = tabCount(o.count)
		if (hide) return typeof n === 'number' ? `${o.label} (${n})` : o.label
		return shortOf(o) !== o.label ? o.label : undefined
	}

	// One pill for the choice that slides between options (placed without motion on first paint
	// and on a resize; a fade under reduced motion).
	$effect(() => {
		if (!ref || menu) return
		return slidePill(ref, SEGMENTED_PILL, { pill: flourishOn('sliding-tabs') })
	})

	/**
	 * A bar that refits after a pick (a new layout has other buttons) can swap this between its
	 * collapsed and full forms while it, or its menu, has focus. The form going away notes that,
	 * and the one coming in takes focus, so a pick never drops focus on <body>.
	 */
	let menuOpen = $state(false)
	let refocus = false
	function keepFocus(el: HTMLElement) {
		if (refocus) {
			refocus = false
			const target = el.matches('button') ? el : (el.querySelector<HTMLElement>('[data-state="on"]') ?? el)
			target.focus({ preventScroll: true })
		}
		// Tracked by events: by the time the form is torn down it may be out of the page, and focus with it.
		let focused = el.contains(el.ownerDocument.activeElement)
		const on = () => (focused = true)
		const off = (e: FocusEvent) => (focused = !!(e.relatedTarget instanceof Node && el.contains(e.relatedTarget)))
		el.addEventListener('focusin', on)
		el.addEventListener('focusout', off)
		return () => {
			el.removeEventListener('focusin', on)
			el.removeEventListener('focusout', off)
			if (menuOpen || focused) refocus = true
		}
	}

	function pick(next: T) {
		if (next === value) return
		value = next
		onchange?.(next)
	}

	// Left and Right step, wrapping; a radio group also steps on Up and Down (the APG's radio
	// group has no orientation); Home and End go to the first and last.
	const STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }
	const RADIO_STEPS: Record<string, number> = { ...STEPS, ArrowDown: 1, ArrowUp: -1 }

	function onkeydown(event: KeyboardEvent) {
		const live = options.filter((o) => !o.disabled)
		const at = live.findIndex((o) => o.value === value)
		const step = (kind === 'tabs' ? STEPS : RADIO_STEPS)[event.key]
		const next =
			event.key === 'Home' ? live[0] : event.key === 'End' ? live.at(-1) : step ? live[(at + step + live.length) % live.length] : undefined
		if (!next) return
		event.preventDefault()
		pick(next.value)
		ref?.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus()
	}
</script>

{#if menu}
	{@const now = options.find((o) => o.value === value)}
	<DropdownMenu.Root bind:open={menuOpen}>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="sm" class="parasol-seg-menu gap-1 px-2 font-normal {cls}" aria-label="{label}: {now?.label ?? ''}" data-collapsed {@attach keepFocus} {@attach shellTooltip(`${label}: ${now?.label ?? ''}`)}>
					{#if now?.icon}<ParasolIcon name={now.icon} class="size-4" />{:else}<span>{now?.label}</span>{/if}
					<ParasolIcon name="lucide:chevron-down" class="size-3 opacity-60" />
				</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="start" class="min-w-44">
			<DropdownMenu.RadioGroup {value} onValueChange={(v) => pick(v as T)}>
				{#each options as o (o.value)}
					<DropdownMenu.RadioItem value={o.value} disabled={o.disabled} data-value={o.value}>{#if o.icon}<ParasolIcon name={o.icon} />{/if}<DropdownMenu.ItemText text={o.label} />{#if typeof tabCount(o.count) === 'number'}<DropdownMenu.Shortcut>{o.count}</DropdownMenu.Shortcut>{/if}</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{:else}
<div
	bind:this={ref}
	class="parasol-seg {cls}"
	data-labels={hide ? 'hide' : 'show'}
	role={kind === 'tabs' ? 'tablist' : 'radiogroup'}
	aria-label={label}
	tabindex="-1"
	{onkeydown}
	{@attach keepFocus}
>
	{#each options as o (o.value)}
		{@const on = o.value === value}
		<button
			{...optionProps?.(o, on)}
			type="button"
			class="parasol-seg-item"
			class:on
			data-state={on ? 'on' : 'off'}
			data-value={o.value}
			role={kind === 'tabs' ? 'tab' : 'radio'}
			aria-selected={kind === 'tabs' ? on : undefined}
			aria-checked={kind === 'tabs' ? undefined : on}
			aria-label={o.name ?? tabCountName(o.label, o.count)}
			tabindex={on ? 0 : -1}
			{@attach shellTooltip(tipOf(o))}
			disabled={o.disabled}
			onclick={(e) => (on && onreselect ? onreselect(o.value, e.currentTarget, e) : pick(o.value))}
		>
			{#if item}
				{@render item(o, on)}
			{:else}
				{#if o.icon}<ParasolIcon name={o.icon} class="parasol-seg-icon size-(--parasol-icon-md)" />{/if}
				<span class="parasol-seg-label">{shortOf(o)}</span>
				{#if tabCount(o.count) !== undefined}<TabCount count={tabCount(o.count)!} />{/if}
			{/if}
		</button>
	{/each}
</div>
{/if}

<style>
	/* No track: the options sit straight on whatever holds them. */
	.parasol-seg {
		display: inline-flex;
		flex: none;
		gap: var(--parasol-space-1);
		align-items: center;
		height: var(--parasol-control-h-md);
		/* focus-ok: the group is never a Tab stop (tabindex -1, focused only to hand focus on); each option draws the ring. */
		outline: none;
	}
	.parasol-seg-item {
		/* In a bar, every control is the bar's one height (rule 101): the bar sets --parasol-bar-control-h. */
		--parasol-seg-h: var(--parasol-bar-control-h, calc(var(--parasol-control-h-md) - var(--parasol-space-1)));
		height: var(--parasol-seg-h);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3125rem;
		min-width: 0;
		padding: 0 0.5rem;
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-label);
		font-weight: 500;
		white-space: nowrap;
		color: var(--muted-foreground);
		cursor: pointer;
		@media (hover: hover) {
			&:hover:not(.on):not(:disabled) {
				color: var(--foreground);
				background: var(--parasol-tint-hover);
			}
		}
		/* The chosen option: a fill of its own, no raised shadow (rule 82: a tint, so it sits lighter than a dark surface). */
		&.on {
			background: var(--parasol-tint-active);
			color: var(--foreground);
		}
		&:disabled {
			cursor: not-allowed;
			opacity: 0.5;
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
	}
	/* Icons only: each option is a square icon button, the kit Button's icon size beside it (rules 63
	   and 64): 28 with a 16px icon in a bar (a page toolbar's icon-sm buttons), 24 with a 14px icon. */
	.parasol-seg[data-labels='hide'] .parasol-seg-item {
		width: var(--parasol-seg-h);
		padding: 0;
	}
	.parasol-seg[data-labels='hide'] :global(.parasol-seg-icon) {
		--parasol-seg-icon: clamp(var(--parasol-icon-sm), calc(var(--parasol-seg-h) - var(--parasol-icon-button-md) + var(--parasol-icon-md)), var(--parasol-icon-md));
		width: var(--parasol-seg-icon);
		height: var(--parasol-seg-icon);
	}
	.parasol-seg[data-labels='hide'] :global(.parasol-seg-label),
	.parasol-seg[data-labels='hide'] :global(.parasol-tab-count) {
		display: none;
	}
</style>
