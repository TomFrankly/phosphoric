<!--
  A picture's action bar: a small toolbar of registered actions in its parent's top-right corner
  (6px in), shown while the parent is pointed at or holds focus. `place="bottom"` centres it on
  the parent's bottom edge instead, always shown (a lightbox's picture). Each button is an
  action's icon; its tooltip and name are the action's label (what it will do now, rule 94) and
  shortcut, it runs the action,
  and it is off while the action can't run. One Tab stop: ← → move between the buttons, Home and
  End jump to the ends (rule 30).

  Give it the actions from the app's registry, by id, or as actions bound to this picture (an
  app whose actions take a target makes one per picture):

    <div class="relative">
      <img … />
      <ActionBar label="Picture" registry={actions} actions={['image.expand', 'image.download']} />
    </div>

  On a small picture the buttons would cover it: below `fullFrom` (the parent's width in pixels;
  by default twice the full bar's width, so the bar never takes more than half the picture) the
  bar is one ⋯ button whose menu lists every action, with its icon, label and shortcut.

  `menuAll` lists the buttons' actions in that menu too, above the `more` ones.

  `more` actions always sit in a ⋯ menu at the end of the bar, after the buttons: the ones used
  less (a cover's Open large, Info, Remove), so the bar stays small. Folded, they follow the
  buttons' actions in the one menu, under a line. `menuEnd` adds a section of the owner's own at
  the menu's end, under a line (a cover's Cover height choices): DropdownMenu parts.

  `place="float"` leaves the placing to its owner and is always shown: SelectionBar puts it over
  selected text.

  The parent needs `position: relative`. Inside a scaled-down view set `--parasol-view-scale` on the
  view (0.5 at half size) and the bar keeps its real size. Exports and screenshots skip it: it
  carries `data-export-skip`.
-->
<script lang="ts" module>
	import type { Action } from '../../actions'
	/** What a button needs from an action. */
	export type BarAction = Pick<Action, 'id' | 'label' | 'labelNow' | 'icon' | 'keys' | 'enabled' | 'run'>
</script>

<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { bindingKeys, labelOf, type ActionRegistry } from '../../actions'
	import { isMacOs } from '../../shortcut-keys'
	import type { Snippet } from 'svelte'
	import * as DropdownMenu from '../dropdown-menu'

	let {
		label,
		actions,
		more = [],
		menuAll = false,
		menuEnd,
		registry,
		place = 'corner',
		fullFrom,
		class: className = '',
		'data-testid': testid = 'action-bar',
	}: {
		/** The toolbar's name, what the actions act on: "Picture", "Thumbnail". */
		label: string
		/** The buttons, in order: action ids (looked up in `registry`) or actions. */
		actions: (string | BarAction)[]
		/** Actions that live in a ⋯ menu at the end of the bar, never as buttons. */
		more?: (string | BarAction)[]
		/** The ⋯ menu lists the buttons' actions too, above the `more` ones (as Notion's picture menu does), so every action is in one list. */
		menuAll?: boolean
		/** A section of DropdownMenu parts at the ⋯ menu's end, under a line. */
		menuEnd?: Snippet
		/** The app's action registry, where `actions` and `more` given as ids are looked up. */
		registry?: ActionRegistry
		/** In the top-right corner, shown on hover and focus; centered on the bottom edge, always shown; or `float`: where its owner puts it, always shown (SelectionBar). */
		place?: 'corner' | 'bottom' | 'float'
		/** The parent's width (px) from which every button shows; narrower, one ⋯ menu. Default: twice the full bar. */
		fullFrom?: number
		/** Classes added to the bar. */
		class?: string
		/** The bar's test id. Default: 'action-bar'. */
		'data-testid'?: string
	} = $props()

	const mac = isMacOs()
	const look = (list: (string | BarAction)[]) =>
		list.flatMap((a): BarAction[] => {
			const found = typeof a === 'string' ? registry?.get(a) : a
			return found ? [found] : []
		})
	const items = $derived(look(actions))
	const extra = $derived(look(more))
	const can = (a: BarAction) => (a.enabled ? a.enabled() : true)
	/** The button that holds the Tab stop. */
	let stop = $state(0)
	const first = $derived(items.findIndex(can))
	const holder = $derived(items[stop] && can(items[stop]) ? stop : first)

	/** A button is 1.5rem with 1px between, in 2px of padding and a 1px border. */
	const buttons = $derived(items.length + (extra.length || menuEnd || menuAll ? 1 : 0))
	const fullWidth = $derived(buttons * 24 + Math.max(0, buttons - 1) + 6)
	const threshold = $derived(fullFrom ?? fullWidth * 2)
	/** The parent's width; 0 until measured (and where nothing is laid out), which shows every button. */
	let room = $state(0)
	const folded = $derived(buttons > 1 && room > 0 && room < threshold)
	let menuOpen = $state(false)
	/** The ⋯ menu's actions: every action when folded, else the `more` ones. */
	const menuGroups = $derived(folded || menuAll ? [items, extra].filter((g) => g.length) : [extra])
	const measure = (bar: HTMLElement) => {
		const parent = bar.parentElement
		if (!parent || typeof ResizeObserver === 'undefined') return
		const ro = new ResizeObserver(() => (room = parent.clientWidth))
		ro.observe(parent)
		return () => ro.disconnect()
	}

	function onkeydown(e: KeyboardEvent) {
		const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
		const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
		const n = buttons.length
		if (!n) return
		const rtl = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl'
		const next = rtl ? 'ArrowLeft' : 'ArrowRight'
		const prev = rtl ? 'ArrowRight' : 'ArrowLeft'
		const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === next ? (at + 1) % n : e.key === prev ? (at - 1 + n) % n : -1
		if (to < 0) return
		e.preventDefault()
		e.stopPropagation()
		buttons[to].focus()
	}
</script>

<div class="parasol-action-bar {className}" class:bottom={place === 'bottom'} class:float={place === 'float'} class:open={menuOpen} role="toolbar" tabindex="-1" aria-label={label} aria-orientation="horizontal" data-export-skip="" data-folded={folded ? '' : undefined} data-testid={testid} {onkeydown} {@attach measure}>
	{#snippet menu()}
		<DropdownMenu.Root bind:open={menuOpen}>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<button {...props} type="button" class="parasol-action-bar-button" tabindex={folded || holder < 0 ? 0 : -1} aria-label="{label} actions" data-testid="{testid}-more" {@attach shellTooltip({ text: folded ? `${label} actions` : 'More' })}>
						<ParasolIcon name="lucide:ellipsis" class="size-3.5" />
					</button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-44" data-testid="{testid}-menu">
				{#each menuGroups as group, g (g)}
					{#if g > 0}<DropdownMenu.Separator />{/if}
					{#each group as a (a.id)}
						{@const keys = a.keys?.[0]}
						<DropdownMenu.Item disabled={!can(a)} onSelect={() => can(a) && a.run()} data-testid="{testid}-{a.id}">
							<ParasolIcon name={a.icon ?? 'lucide:circle'} />{labelOf(a)}
							{#if keys}<DropdownMenu.Shortcut keys={bindingKeys(keys, mac)} />{/if}
						</DropdownMenu.Item>
					{/each}
				{/each}
				{#if menuEnd}
					{#if menuGroups.some((g) => g.length)}<DropdownMenu.Separator />{/if}
					{@render menuEnd()}
				{/if}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/snippet}
	{#if folded}
		{@render menu()}
	{:else}
		{#each items as a, n (a.id)}
			{@const keys = a.keys?.[0]}
			<button
				type="button"
				class="parasol-action-bar-button"
				tabindex={n === holder ? 0 : -1}
				aria-label={labelOf(a)}
				aria-keyshortcuts={keys ? keys.replace('Mod', mac ? 'Meta' : 'Control') : undefined}
				disabled={!can(a)}
				data-testid="{testid}-{a.id}"
				onfocus={() => (stop = n)}
				onclick={() => can(a) && a.run()}
				{@attach shellTooltip({ text: labelOf(a), keys: keys ? bindingKeys(keys, mac) : undefined })}>
				<ParasolIcon name={a.icon ?? 'lucide:circle'} class="size-3.5" />
			</button>
		{/each}
		{#if extra.length || menuEnd || menuAll}{@render menu()}{/if}
	{/if}
</div>

<style>
	/* Hidden until its parent is pointed at or holds focus; held to the corner at its real size. */
	.parasol-action-bar {
		position: absolute;
		top: var(--parasol-space-1-5);
		right: var(--parasol-space-1-5);
		z-index: 3;
		display: flex;
		align-items: center;
		gap: 1px;
		padding: 2px;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-elevation-popover);
		opacity: 0;
		transition: opacity 0.12s;
		transform: scale(calc(1 / var(--parasol-view-scale, 1)));
		transform-origin: top right;
	}
	.parasol-action-bar.bottom {
		top: auto;
		right: auto;
		bottom: var(--parasol-space-3);
		left: 50%;
		opacity: 1;
		transform: translateX(-50%) scale(calc(1 / var(--parasol-view-scale, 1)));
		transform-origin: bottom center;
	}
	.parasol-action-bar.float {
		position: static;
		opacity: 1;
		transform: none;
	}
	:global(*:hover) > .parasol-action-bar,
	:global(*:focus-within) > .parasol-action-bar,
	.parasol-action-bar.open {
		opacity: 1;
	}
	/* Without a pointer to hover, the bar stays shown. */
	@media (hover: none) {
		.parasol-action-bar {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-action-bar {
			transition: none;
		}
	}
	.parasol-action-bar-button {
		display: grid;
		place-items: center;
		/* Under a finger, its target (DesktopShell). */
		width: var(--parasol-finger, 1.5rem);
		height: var(--parasol-finger, 1.5rem);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		cursor: pointer;
		@media (hover: hover) {
			&:hover:not(:disabled) {
				color: var(--foreground);
				background: var(--parasol-tint-hover);
			}
		}
		&:disabled {
			cursor: default;
			opacity: 0.4;
		}
	}
	@media print {
		.parasol-action-bar {
			display: none;
		}
	}
</style>
