<!--
  A phone's tab bar: 3–5 tabs across the bottom of the screen, each an icon over its label (iOS's
  tab bar, Notion's Home · Search · Inbox). The tab in `value` is the current one (aria-current);
  pressing another makes it current and calls `onselect`. An item with `onclick` is an action, not
  a place (New): it runs and the current tab stays. `count` is a badge on the icon.

  Its bottom padding keeps it above a phone's home indicator (the safe area, with
  `viewport-fit=cover`); inside a DesktopShell that is `embedded` (a demo on a larger page) the bar
  isn't at the screen's edge, so it pads by its own inset only. Each tab is a Tab stop; ← → (and
  Home / End) move between them, as in any group of buttons in a bar. The labels are always shown,
  so a tab has no tooltip unless it has a shortcut (`keys`, shown as key caps in one).

  Put it in DesktopShell's `tabBar` for its narrow stack, or at the bottom of a phone layout of your own.

    <TabBar label="Notes" bind:value={tab} items={[
      { id: 'home', label: 'Home', icon: 'lucide:house' },
      { id: 'search', label: 'Search', icon: 'lucide:search' },
      { id: 'new', label: 'New', icon: 'lucide:file-plus', onclick: newNote },
    ]} onselect={(id) => id === 'search' && (searching = true)} />
-->
<script lang="ts" module>
	import type { IconName } from '../icons'

	export type TabBarItem = {
		id: string
		label: string
		icon: IconName
		/** An action, not a place: it runs, and the current tab stays. */
		onclick?: () => void
		/** A badge on the icon (unread). */
		count?: number
		/** A shortcut, shown in the tab's tooltip (`Mod+K`). */
		keys?: string
		disabled?: boolean
		testid?: string
	}
</script>

<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from './shellTooltip.svelte'
	import { bindingKeys } from '../actions'
	import { isMacOs } from '../shortcut-keys'
	import { shellEmbedded } from './shell-remember'

	let {
		items,
		value = $bindable(),
		onselect,
		label = 'Tabs',
		class: className = '',
	}: {
		/** The tabs, 3 to 5. */
		items: TabBarItem[]
		/** The current tab's id. */
		value?: string
		/** A tab (not an action) was pressed: its id, also while it is already current (scroll home back to the top). */
		onselect?: (id: string) => void
		/** The bar's accessible name. */
		label?: string
		/** Classes added to the bar. */
		class?: string
	} = $props()

	// An embedded shell's bar isn't at the screen's edge.
	const embedded = shellEmbedded()
	const atEdge = $derived(!embedded())

	function press(item: TabBarItem) {
		if (item.onclick) return item.onclick()
		value = item.id
		onselect?.(item.id)
	}

	/** ← → Home End between the tabs, which stay a Tab stop each. */
	function onkeydown(e: KeyboardEvent) {
		if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
		const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
		const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
		if (at < 0) return
		const rtl = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl'
		const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0
		const to = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : step ? (at + step + buttons.length) % buttons.length : -1
		if (to < 0) return
		e.preventDefault()
		buttons[to].focus()
	}
</script>

<nav class="parasol-tab-bar {className}" aria-label={label} data-edge={atEdge || undefined}>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<ul class="parasol-tab-bar-list" {onkeydown}>
		{#each items as item (item.id)}
			{@const current = !item.onclick && item.id === value}
			<li class="parasol-tab-bar-li">
				<button
					type="button"
					class="parasol-tab-bar-tab"
					aria-current={current ? 'page' : undefined}
					data-current={current || undefined}
					disabled={item.disabled}
					data-testid={item.testid}
					{@attach shellTooltip(item.keys ? { text: item.label, keys: bindingKeys(item.keys, isMacOs()) } : undefined)}
					onclick={() => press(item)}
				>
					<span class="parasol-tab-bar-icon">
						<ParasolIcon name={item.icon} class="size-5" />
						{#if item.count}<span class="parasol-tab-bar-count" aria-hidden="true">{item.count > 99 ? '99+' : item.count}</span>{/if}
					</span>
					<span class="parasol-tab-bar-label">{item.label}{#if item.count}<span class="sr-only">, {item.count}</span>{/if}</span>
				</button>
			</li>
		{/each}
	</ul>
</nav>

<style>
	.parasol-tab-bar {
		flex: none;
		border-top: 1px solid var(--border-subtle);
		background: var(--sidebar, var(--background));
		color: var(--muted-foreground);
		padding-bottom: var(--parasol-space-1);
	}
	/* Above a phone's home indicator, when the page reaches under it (viewport-fit=cover). */
	.parasol-tab-bar[data-edge] {
		padding-bottom: max(var(--parasol-space-1), env(safe-area-inset-bottom, 0px));
	}
	.parasol-tab-bar-list {
		display: flex;
		margin: 0;
		padding: 0 var(--parasol-space-1);
		list-style: none;
	}
	.parasol-tab-bar-li {
		flex: 1 1 0;
		min-width: 0;
	}
	.parasol-tab-bar-tab {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.125rem;
		width: 100%;
		/* A finger's target (44px) and the label under it. */
		min-height: 3rem;
		padding: var(--parasol-space-1) 0 0;
		border-radius: var(--parasol-radius-8);
		background: transparent;
		color: inherit;
		-webkit-tap-highlight-color: transparent;
		touch-action: manipulation;
		@media (hover: hover) {
			&:hover:not(:disabled) {
				color: var(--foreground);
			}
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
		&:disabled {
			opacity: 0.5;
		}
	}
	.parasol-tab-bar-tab[data-current] {
		color: var(--foreground-strong);
	}
	.parasol-tab-bar-icon {
		position: relative;
		display: inline-flex;
	}
	.parasol-tab-bar-count {
		position: absolute;
		top: -0.25rem;
		inset-inline-start: calc(100% - 0.375rem);
		min-width: 1rem;
		height: 1rem;
		padding: 0 0.25rem;
		border-radius: 999px;
		background: var(--primary);
		color: var(--primary-foreground);
		font-size: var(--parasol-type-min);
		font-weight: 600;
		line-height: 1rem;
		text-align: center;
	}
	.parasol-tab-bar-label {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		line-height: 1.2;
	}
</style>
