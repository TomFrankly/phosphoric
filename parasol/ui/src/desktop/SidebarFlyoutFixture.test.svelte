<script lang="ts">
	import DesktopShell from './DesktopShell.svelte'
	import Sidebar from './Sidebar.svelte'
	import SidebarItem from './SidebarItem.svelte'
	import SidebarToggle from './SidebarToggle.svelte'
	import type { SidebarMode } from './sidebar'

	let { mode = $bindable<SidebarMode>('hidden'), keys = [] as string[], flyout = true, covered = false }: { mode?: SidebarMode; keys?: string[]; flyout?: boolean; covered?: boolean } = $props()
</script>

<DesktopShell>
	{#snippet sidebar()}
		<Sidebar title="Mail" collapse="hidden" bind:mode {keys} {flyout}>
			<SidebarItem icon="lucide:mail" label="Inbox" />
		</Sidebar>
	{/snippet}
	<!-- `covered`: a list's bar under a full page, inert, with its own Show sidebar button first. -->
	{#if covered}<div class="covered" inert><header><SidebarToggle /></header></div>{/if}
	<header><SidebarToggle /><input aria-label="Search" /></header>
</DesktopShell>
