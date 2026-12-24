<!--
  A row of filters between ListHeader and ListSearch (a project menu, a status menu, a sort menu).
  It sits on the list's box edges (rule 37), like the header above and the search field below, so
  a menu's box starts where the search field's box starts; no padding of your own. `end` holds
  what sits at the row's end (a sort menu). One line: it never wraps or clips (rule 58).

  It fits itself: fitBar measures the row and steps it down, and the kit parts in it
  (SegmentedControl, BarButton) follow on their own: short labels, then icons only, then the
  switcher as a menu. It is one Tab stop (rovingToolbar, flourish 115): ← → move between its
  menus and buttons, and Tab comes back to the one last used. Menus of your own read the step from the snippets' argument (BAR_STEP),
  e.g. a trigger showing only its icon from step 2, or a filter folding into a menu.

    <ListHeader title="Tasks" count="22 open" />
    <ListToolbar>
      <Select.Root …>…</Select.Root>
      {#snippet end()}<Select.Root …>…</Select.Root>{/snippet}
    </ListToolbar>
    <ListSearch … />
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { fitBar } from '../fit-bar'
	import { rovingToolbar } from '../roving-toolbar'
	import { BAR_STEPS, provideBarStep } from './barStep'

	let {
		label = 'Filters',
		children,
		end,
		step = $bindable(0),
		steps = BAR_STEPS,
	}: {
		/** The toolbar's accessible name. Default: 'Filters'. */
		label?: string
		/** The filters; get the row's step (0 full, 1 short labels, 2 icons, 3 menus: BAR_STEP). */
		children?: Snippet<[number]>
		/** What sits at the row's end (a sort menu); gets the row's step, as `children` does. */
		end?: Snippet<[number]>
		/** The row's step, set as it fits (rule 58). */
		step?: number
		/** The last step: the kit's three, or more for forms of your own. */
		steps?: number
	} = $props()

	provideBarStep(() => step)
</script>

<!-- A toolbar, one Tab stop for its menus' buttons (rule 30, rovingToolbar): ← → move between them. A switcher in it keeps its own stop and arrows. -->
<div class="parasol-list-toolbar" role="toolbar" aria-label={label} {@attach rovingToolbar()} data-step={step} {@attach fitBar({ steps, step: () => step, set: (n) => (step = n) })}>
	{@render children?.(step)}
	{#if end}<div class="parasol-list-toolbar-end">{@render end(step)}</div>{/if}
</div>

<style>
	.parasol-list-toolbar {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		flex: none;
		min-width: 0;
		overflow: hidden;
		padding: calc(var(--parasol-inset) / 2) var(--parasol-list-edge-end, var(--parasol-inset)) 0 var(--parasol-list-edge, var(--parasol-inset));
	}
	/* What a form needs is its natural width (fitBar): nothing shrinks under its neighbour. */
	.parasol-list-toolbar > :global(*) {
		flex-shrink: 0;
	}
	.parasol-list-toolbar-end {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin-inline-start: auto;
	}
</style>
