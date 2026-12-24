<!--
  A pane's own tab row (a dock, an inspector, a settings section): picks which panel shows below it.
  Design gallery: design/tabs-gallery, Pane tabs (2026-11-22).

  - `look`: "fill" (default) is the switchers' look: 28px, the chosen tab on the tint-active fill
    that slides (the `sliding-tabs` flourish), no track. "underline" is a dock's tabs: names on
    the bar, the open one in full contrast with a 2px line on the bar's bottom edge; put it in a
    bar (a pane header) so the line lands on the bar's edge.
  - `icons`: each tab's icon before its name (off by default). `'only'` shows the icon alone, as a
    writing app's side pane does: the name is the tab's accessible name and its tooltip.
  - `overflow`: "menu" (default) folds the tabs that don't fit into "N more" at the row's end, the
    open tab always showing (rule 105). "scroll" scrolls the row sideways with a fade on each side
    that has more, the open tab kept in view with its neighbour peeking (rule 20).
  - A tab with `closable` gets a × (on the open tab and under the pointer), closes on a
    middle-click and on Delete; `onclose` does the closing.

  The WAI-ARIA tabs pattern with automatic activation: one Tab stop (the open tab), ← → Home End
  move to a tab in the row and open it (folded tabs open from "N more"). Pair it with TabPanel
  (same `id`) for the panel's role and labelling. It never wraps (rule 82).
-->
<script lang="ts" module>
	import type { IconName } from '../../icons'

	export type PaneTab<Id extends string = string> = {
		id: Id
		label: string
		icon?: IconName
		/** The tooltip, if the label alone doesn't say enough. */
		tip?: string
		/** Shows a × and closes on a middle-click or Delete (`onclose`). */
		closable?: boolean
		disabled?: boolean
	}
</script>

<script lang="ts" generics="Id extends string">
	import { tick } from 'svelte'
	import ParasolIcon from '../../icon.svelte'
	import * as DropdownMenu from '../dropdown-menu'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { flourishOn } from '../../flourish/flag.svelte'
	import { slidePill, type PillKind } from '../toggle-group/slide'
	import { fitTabs, stepTab } from './tabs-logic'
	import { fadeMask, revealItem, scrollEdges, wheelSideways } from './strip-scroll'
	import { tabIds } from './ids'

	let {
		items,
		value = $bindable(),
		label,
		look = 'fill',
		icons = false,
		overflow = 'menu',
		onchange,
		onclose,
		id: idProp,
		class: cls = '',
		testid,
	}: {
		/** The tabs, in order. */
		items: PaneTab<Id>[]
		/** The open tab's id. Bindable. */
		value: Id
		/** The row's accessible name ("Inspector", "Settings sections"). */
		label: string
		/** 'fill' is the switchers' sliding fill; 'underline' is a dock's tabs, the open one with a 2px line on the bar's bottom edge. Default: 'fill'. */
		look?: 'fill' | 'underline'
		/** Shows each tab's icon before its name; `'only'` shows the icon alone, with the name as its accessible name and tooltip. */
		icons?: boolean | 'only'
		/** When the tabs don't fit: 'menu' folds the rest into "N more" at the end; 'scroll' scrolls the row sideways. Default: 'menu'. */
		overflow?: 'menu' | 'scroll'
		/** Called after `value` changes, with the new value. */
		onchange?: (id: Id) => void
		/** Close a `closable` tab. Open another first if it was the open one (afterClose helps). */
		onclose?: (id: Id) => void
		/** Ties the tabs to their TabPanels: pass the same `id` to each TabPanel. */
		id?: string
		/** Classes added to the row. */
		class?: string
		/** Test id on the row. */
		testid?: string
	} = $props()

	const uid = $props.id()
	const ids = $derived(tabIds(idProp ?? uid))
	const PILL: PillKind = { item: ':scope > .parasol-ptab', on: '[data-state="on"]', slot: 'pane-tabs-pill', shadow: 'box' }

	let root = $state<HTMLElement | null>(null)
	let list = $state<HTMLElement | null>(null)
	let measure = $state<HTMLElement | null>(null)

	// ---- "N more": measure every tab off screen, then show those that fit ----
	let room = $state(0)
	let widths = $state<number[]>([])
	let moreWidth = $state(0)
	const GAP = 2
	const activeIndex = $derived(items.findIndex((t) => t.id === value))
	const shownIdx = $derived(
		overflow === 'menu' && room > 0 && widths.length === items.length
			? fitTabs(widths, activeIndex, room, moreWidth + GAP, GAP)
			: items.map((_, i) => i),
	)
	const shown = $derived(shownIdx.map((i) => items[i]))
	const folded = $derived(overflow === 'menu' ? items.filter((_, i) => !shownIdx.includes(i)) : [])

	function measureAll() {
		if (!measure) return
		const els = [...measure.querySelectorAll<HTMLElement>('[data-measure-tab]')]
		widths = els.map((el) => el.offsetWidth)
		moreWidth = measure.querySelector<HTMLElement>('[data-measure-more]')?.offsetWidth ?? 0
	}

	$effect(() => {
		if (!root || overflow !== 'menu') return
		const ro = new ResizeObserver(() => (room = root!.clientWidth))
		ro.observe(root)
		return () => ro.disconnect()
	})
	$effect(() => {
		// Re-measure when the tabs, their look or the icons change (and once fonts have loaded).
		void items.map((t) => t.label + (t.icon ?? '') + (t.closable ? 'x' : ''))
		void look
		void icons
		if (overflow !== 'menu') return
		measureAll()
		void document.fonts?.ready.then(measureAll)
	})

	// ---- the sliding fill ----
	$effect(() => {
		if (!list) return
		void look
		return slidePill(list, PILL, { pill: flourishOn('sliding-tabs') })
	})

	// ---- scroll: the open tab in view, fades at the sides with more ----
	let edges = $state({ start: false, end: false })
	let firstReveal = true
	$effect(() => {
		if (overflow !== 'scroll' || !list) return
		const v = value
		const el = list.querySelector<HTMLElement>(`.parasol-ptab[data-id="${CSS.escape(v)}"]`)
		if (el) revealItem(list, el, !firstReveal)
		firstReveal = false
	})
	$effect(() => {
		if (overflow !== 'scroll' || !list) return
		const el = list
		const ro = new ResizeObserver(() => {
			edges = scrollEdges(el)
			const on = el.querySelector<HTMLElement>('.parasol-ptab[data-state="on"]')
			if (on) revealItem(el, on, false)
		})
		ro.observe(el)
		return () => ro.disconnect()
	})

	// ---- picking and keys ----
	async function pick(next: Id, focus = false) {
		if (next !== value) {
			value = next
			onchange?.(next)
		}
		if (!focus) return
		await tick()
		list?.querySelector<HTMLElement>(`.parasol-ptab[data-id="${CSS.escape(next)}"] [role="tab"]`)?.focus()
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.altKey || event.metaKey || event.ctrlKey) return
		// The keys step the tabs in the row; folded ones are in "N more" (rule 105).
		const row = overflow === 'menu' ? shown : items
		const from = row.findIndex((t) => t.id === (event.target as HTMLElement).closest<HTMLElement>('.parasol-ptab')?.dataset.id)
		if (event.key === 'Delete' || event.key === 'Backspace') {
			const t = row[from]
			if (t?.closable && onclose) {
				event.preventDefault()
				onclose(t.id)
			}
			return
		}
		const to = stepTab(
			row.map((t) => !t.disabled),
			from < 0 ? Math.max(0, row.findIndex((t) => t.id === value)) : from,
			event.key,
		)
		if (to < 0) return
		event.preventDefault()
		void pick(row[to].id, true)
	}

	/** The tab shows its icon alone: its name is in the tooltip and the accessible name. */
	const bare = (t: PaneTab<Id>) => icons === 'only' && !!t.icon
	const tipOf = (t: PaneTab<Id>) => t.tip ?? (bare(t) ? t.label : undefined)
</script>

{#snippet inside(t: PaneTab<Id>)}
	{#if icons && t.icon}<ParasolIcon name={t.icon} class="parasol-ptab-icon" />{/if}
	{#if !bare(t)}<span class="parasol-ptab-label">{t.label}</span>{/if}
{/snippet}

<div
	bind:this={root}
	class="parasol-ptabs {cls}"
	data-look={look}
	data-overflow={overflow}
	data-testid={testid}
>
	<!-- svelte-ignore a11y_interactive_supports_focus -->
	<div
		bind:this={list}
		class="parasol-ptabs-list"
		role="tablist"
		aria-label={label}
		aria-orientation="horizontal"
		tabindex="-1"
		style:mask-image={overflow === 'scroll' ? fadeMask(edges) : undefined}
		style:-webkit-mask-image={overflow === 'scroll' ? fadeMask(edges) : undefined}
		onscroll={() => list && (edges = scrollEdges(list))}
		onwheel={(e) => overflow === 'scroll' && list && wheelSideways(e, list)}
		{onkeydown}
	>
		{#each shown as t (t.id)}
			{@const on = t.id === value}
			{@const x = !!(onclose && t.closable)}
			<span class="parasol-ptab" class:closable={x} data-id={t.id} data-state={on ? 'on' : 'off'} data-icon-only={bare(t) || undefined} role="presentation">
				<button
					type="button"
					role="tab"
					id={ids.tab(t.id)}
					aria-selected={on}
					aria-label={bare(t) ? t.label : undefined}
					aria-controls={on ? ids.panel(t.id) : undefined}
					aria-keyshortcuts={x ? 'Delete' : undefined}
					tabindex={on ? 0 : -1}
					disabled={t.disabled}
					data-testid="pane-tab-{t.id}"
					{@attach shellTooltip(tipOf(t))}
					onclick={() => pick(t.id)}
					onauxclick={(e) => {
						if (x && e.button === 1) {
							e.preventDefault()
							onclose?.(t.id)
						}
					}}
				>{@render inside(t)}</button>
				<!-- The × is for the pointer only (aria-hidden): a tablist may hold only tabs, so keys close with Delete, named on the tab by aria-keyshortcuts. -->
				{#if x}
					<button
						type="button"
						class="parasol-ptab-close"
						tabindex="-1"
						aria-hidden="true"
						data-testid="pane-tab-close-{t.id}"
						{@attach shellTooltip({ text: `Close ${t.label}`, keys: 'Delete' })}
						onclick={() => onclose?.(t.id)}
					><ParasolIcon name="lucide:x" /></button>
				{/if}
			</span>
		{/each}
	</div>
	{#if folded.length}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<button {...props} type="button" class="parasol-ptabs-more" data-testid="pane-tabs-more" aria-label="{folded.length} more tabs">
						<span>{folded.length} more</span>
						<ParasolIcon name="lucide:chevron-down" class="parasol-ptabs-more-chev" />
					</button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-44">
				{#each folded as t (t.id)}
					<DropdownMenu.Item disabled={t.disabled} onSelect={() => pick(t.id, true)} data-testid="pane-tabs-more-{t.id}">
						{#if t.icon}<ParasolIcon name={t.icon} />{/if}<DropdownMenu.ItemText text={t.label} />
					</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}

	{#if overflow === 'menu'}
		<!-- Every tab at its own width, off screen, so the row knows what fits. -->
		<div bind:this={measure} class="parasol-ptabs-measure" aria-hidden="true" inert>
			{#each items as t (t.id)}
				<span class="parasol-ptab" class:closable={!!(onclose && t.closable)} data-icon-only={bare(t) || undefined} data-measure-tab><span class="parasol-ptab-btn">{@render inside(t)}</span>{#if onclose && t.closable}<span class="parasol-ptab-close"></span>{/if}</span>
			{/each}
			<span class="parasol-ptabs-more" data-measure-more><span>99 more</span><ParasolIcon name="lucide:chevron-down" class="parasol-ptabs-more-chev" /></span>
		</div>
	{/if}
</div>

<style>
	.parasol-ptabs {
		position: relative;
		display: flex;
		align-items: center;
		gap: 2px;
		min-width: 0;
		flex: 1 1 auto;
		align-self: stretch;
	}
	.parasol-ptabs-list {
		position: relative;
		display: flex;
		align-items: center;
		gap: 2px;
		min-width: 0;
		height: 100%;
		overflow: hidden;
		/* focus-ok: the list is never a Tab stop (tabindex -1); each tab draws the ring. */
		outline: none;
	}
	[data-overflow='scroll'] .parasol-ptabs-list {
		overflow-x: auto;
		overflow-y: hidden;
		scrollbar-width: none;
		overscroll-behavior-x: none;
	}
	[data-overflow='scroll'] .parasol-ptabs-list::-webkit-scrollbar {
		display: none;
	}

	/* One tab: the tab button, and its × beside it (a button can't hold a button). */
	.parasol-ptab {
		position: relative;
		display: inline-flex;
		align-items: center;
		flex-shrink: 0;
		height: var(--parasol-bar-control-h, calc(var(--parasol-control-h-md) - var(--parasol-space-1)));
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		transition: color var(--parasol-duration-fast), background-color var(--parasol-duration-fast);
	}
	.parasol-ptab > [role='tab'],
	.parasol-ptab-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.3125rem;
		height: 100%;
		padding: 0 0.5rem;
		border-radius: inherit;
		font-size: var(--parasol-type-label);
		font-weight: 500;
		white-space: nowrap;
		color: inherit;
		cursor: pointer;
	}
	/* focus-ok: the ring follows the keyboard (design rule 87): none while the pointer drives. */
	:global(:root:not([data-focus-source='pointer'])) .parasol-ptab > [role='tab']:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-ptab > [role='tab']:disabled {
		cursor: not-allowed;
		opacity: 0.5;
	}
	/* Icon only: a square the bar's control height, as the bar's icon buttons. */
	.parasol-ptab[data-icon-only] > [role='tab'],
	.parasol-ptab[data-icon-only] > .parasol-ptab-btn {
		justify-content: center;
		width: var(--parasol-bar-control-h, calc(var(--parasol-control-h-md) - var(--parasol-space-1)));
		padding: 0;
	}
	.parasol-ptab[data-icon-only] :global(.parasol-ptab-icon) {
		width: var(--parasol-icon-md);
		height: var(--parasol-icon-md);
	}
	.parasol-ptab.closable > [role='tab'],
	.parasol-ptab.closable > .parasol-ptab-btn {
		padding-right: 1.375rem;
	}
	.parasol-ptab-label {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-ptab :global(.parasol-ptab-icon) {
		width: var(--parasol-icon-sm);
		height: var(--parasol-icon-sm);
		flex-shrink: 0;
	}
	.parasol-ptab:hover,
	.parasol-ptab[data-state='on'] {
		color: var(--foreground);
	}

	/* Fill: the switchers' look (SegmentedControl): hover fill, the chosen one on tint-active. */
	@media (hover: hover) {
		[data-look='fill'] .parasol-ptab:hover:not([data-state='on']) {
			background: var(--parasol-tint-hover);
		}
	}
	[data-look='fill'] .parasol-ptab[data-state='on'] {
		background: var(--parasol-tint-active);
	}
	:global([data-sliding-pill] > .parasol-ptab[data-state='on']) {
		background: transparent !important;
		box-shadow: none !important;
	}

	/* Underline: a dock's tabs. The tab is the bar's height; the line sits on its bottom edge. */
	[data-look='underline'] .parasol-ptab {
		height: 100%;
		border-radius: 0;
	}
	[data-look='underline'] .parasol-ptab[data-state='on'] {
		box-shadow: inset 0 -2px 0 var(--foreground);
	}

	/* The × : on the open tab and under the pointer (always reachable with Delete). */
	.parasol-ptab-close {
		position: absolute;
		right: 0.25rem;
		top: 50%;
		translate: 0 -50%;
		display: inline-grid;
		place-items: center;
		width: 1rem;
		height: 1rem;
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		opacity: 0;
		cursor: pointer;
	}
	.parasol-ptab-close :global(svg) {
		width: 0.75rem;
		height: 0.75rem;
	}
	.parasol-ptab:hover .parasol-ptab-close,
	.parasol-ptab[data-state='on'] .parasol-ptab-close,
	.parasol-ptab-close:focus-visible {
		opacity: 1;
	}
	@media (hover: hover) {
		.parasol-ptab-close:hover:not(:active) {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
	}
	.parasol-ptab-close:active {
		background: var(--parasol-tint-active);
		color: var(--foreground);
	}

	/* "N more" */
	.parasol-ptabs-more {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		flex-shrink: 0;
		height: var(--parasol-bar-control-h, calc(var(--parasol-control-h-md) - var(--parasol-space-1)));
		padding: 0 0.375rem 0 0.5rem;
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-label);
		font-weight: 500;
		white-space: nowrap;
		color: var(--muted-foreground);
		cursor: pointer;
	}
	button.parasol-ptabs-more[data-state='open'] {
		color: var(--foreground);
		background: var(--parasol-tint-hover);
	}
	@media (hover: hover) {
		button.parasol-ptabs-more:hover {
			color: var(--foreground);
			background: var(--parasol-tint-hover);
		}
	}
	/* focus-ok: the ring follows the keyboard (design rule 87): none while the pointer drives. */
	:global(:root:not([data-focus-source='pointer'])) button.parasol-ptabs-more:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-ptabs-more :global(.parasol-ptabs-more-chev) {
		width: 0.75rem;
		height: 0.75rem;
		opacity: 0.7;
	}

	.parasol-ptabs-measure {
		position: absolute;
		left: 0;
		top: 0;
		display: flex;
		visibility: hidden;
		pointer-events: none;
		height: 0;
		overflow: hidden;
		width: max-content;
	}
	.parasol-ptabs-measure > * {
		height: var(--parasol-bar-control-h, calc(var(--parasol-control-h-md) - var(--parasol-space-1)));
	}
</style>
