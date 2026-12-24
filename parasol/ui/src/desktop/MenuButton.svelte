<!--
  The sidebar button a header shows on a phone (ListHeader and PageHeader's `onmenu`, or ViewHost's
  `lead` on a screen that is one view): the menu
  icon, the "Sidebar" tooltip and the accessible name, in one place so no app hand-rolls it.
-->
<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from './shellTooltip.svelte'

	let { onclick }: {
		/** Opens the sidebar's drawer. */
		onclick: () => void
	} = $props()
</script>

<button type="button" class="parasol-menu-button" aria-label="Open sidebar" {@attach shellTooltip('Sidebar')} {onclick}>
	<ParasolIcon name="lucide:menu" class="size-4" />
</button>

<style>
	.parasol-menu-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		/* In a bar with a set control height (a view's toolbar, rule 101) it matches the bar's others. */
		width: var(--parasol-bar-control-h, var(--parasol-control-h-md));
		height: var(--parasol-bar-control-h, var(--parasol-control-h-md));
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		background: transparent;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-icon-hover-bg);
				color: var(--foreground);
			}
		}
	}
</style>
