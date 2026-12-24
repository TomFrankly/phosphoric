<!--
  A dev tool page's toolbar: drawn in the Dev tools shell's title row, after the tool's name, where
  it fits itself as a PageHeader's actions do (rule 58: BarButton and SegmentedControl step down to
  short labels, then icons; a collapsible SearchField folds to its magnifier). Outside a shell (a
  page mounted alone) it draws its own row. The snippet gets the bar's step (0 full … 3 menus).

    <DevToolbar>
      {#snippet children(step)}
        <SearchField collapsible bind:value={query} placeholder="Find an action" />
        <BarButton icon="lucide:refresh-cw" label="Recheck" onclick={recheck} />
      {/snippet}
    </DevToolbar>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { fitBar } from '../fit-bar'
	import { rovingToolbar } from '../roving-toolbar'
	import { provideBarStep } from '../desktop/barStep'
	import { devToolbarSlot } from './toolbar.svelte'

	let { children, label = 'Tool actions' }: {
		/** The tool's controls; gets the bar's step (0 full, 1 short labels, 2 icons, 3 menus). */
		children: Snippet<[number]>
		/** The toolbar's accessible name. Default: 'Tool actions'. */
		label?: string
	} = $props()

	const slot = devToolbarSlot()
	$effect(() => {
		if (!slot) return
		const token = slot.set(children)
		return () => slot.clear(token)
	})

	let step = $state(0)
	// Inside a shell the parts read the title row's step, wherever Svelte looks their context up.
	provideBarStep(() => (slot ? slot.step : step))
</script>

{#if !slot}
	<div class="parasol-dev-toolbar" role="toolbar" aria-label={label} data-step={step} {@attach rovingToolbar()} {@attach fitBar({ steps: 3, step: () => step, set: (n) => (step = n) })}>
		{@render children(step)}
	</div>
{/if}

<style>
	.parasol-dev-toolbar {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		min-width: 0;
		flex: none;
		height: var(--parasol-bar-h-chrome);
		padding-inline: var(--parasol-space-3);
		box-shadow: inset 0 -1px 0 var(--border-subtle);
	}
</style>
