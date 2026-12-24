<!--
  The Sidebar on a phone. A phone has no room for a rail, so the sidebar leaves the layout and
  opens as a drawer from the start edge, over a scrim: the kit Sheet (side="left"), so the focus
  trap, Esc, inert background (rule 29) and focus return (rule 27) come with it. Its rows are the
  same SidebarSection / SidebarItem as on a desktop: render one `nav` snippet in both, so the two
  can't drift apart. Close it after a row is picked (`open = false`), the way a phone nav does.

    {#if viewport.phone}
      <SidebarDrawer bind:open={menuOpen} title="Mail">{@render nav()}</SidebarDrawer>
    {/if}

  The button that opens it goes at the start of the page header (PageHeader's or ListHeader's
  `leading`), with aria-label "Open sidebar". `viewport` is @parasolui/ui/viewport.
-->
<script lang="ts">
	import Sidebar from './Sidebar.svelte'
	import { shellTooltip } from './shellTooltip.svelte'
	import ParasolIcon from '../icon.svelte'
	import * as Sheet from '../components/sheet/index'
	import type { Snippet } from 'svelte'

	let {
		open = $bindable(false),
		title,
		label = 'Sidebar',
		footer,
		children,
	}: {
		/** The drawer is showing. Bindable: close it after a row is picked. */
		open?: boolean
		/** The app's name at the top. */
		title: string
		/** The nav's accessible name. */
		label?: string
		/** The bottom of the drawer, under the rows. */
		footer?: Snippet
		/** The nav: the same SidebarSections and SidebarItems the desktop Sidebar draws. */
		children?: Snippet
	} = $props()
</script>

<Sheet.Root bind:open>
	<Sheet.Content side="left" showCloseButton={false} class="parasol-sidebar-drawer" aria-label={label}>
		<Sheet.Title class="sr-only">{title}</Sheet.Title>
		<Sidebar {label} collapsible={false} resizable={false} {footer}>
			{#snippet header()}
				<span class="parasol-drawer-head">
					<span class="parasol-drawer-title">{title}</span>
					<button
						type="button"
						class="parasol-drawer-close"
						aria-label="Close sidebar"
						{@attach shellTooltip({ text: 'Close', keys: 'esc' })}
						onclick={() => (open = false)}
					>
						<ParasolIcon name="lucide:x" class="size-4" />
					</button>
				</span>
			{/snippet}
			{@render children?.()}
		</Sidebar>
	</Sheet.Content>
</Sheet.Root>

<style>
	:global([data-slot='dialog-content'].parasol-sidebar-drawer) {
		--parasol-modal-sheet-width: 17rem;
		gap: 0;
		padding: 0;
		background: var(--sidebar);
	}
	:global(.parasol-sidebar-drawer .parasol-sidebar) {
		flex: 1;
		width: 100%;
		box-shadow: none;
	}
	.parasol-drawer-head {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.parasol-drawer-title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-drawer-close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: var(--parasol-control-h-md);
		height: var(--parasol-control-h-md);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		background: transparent;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
</style>
