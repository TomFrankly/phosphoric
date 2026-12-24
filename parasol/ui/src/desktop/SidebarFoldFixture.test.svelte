<script lang="ts">
	import Sidebar from './Sidebar.svelte'
	import SidebarItem from './SidebarItem.svelte'
	import SidebarSection from './SidebarSection.svelte'
	import type { SidebarMode } from './sidebar'

	let { open = $bindable(true), mode = 'open' }: { open?: boolean; mode?: SidebarMode } = $props()
</script>

<Sidebar title="Notes" {mode}>
	<SidebarSection label="Folders" collapsible bind:open>
		{#snippet actions()}<button type="button" aria-label="Folder options">⋯</button>{/snippet}
		<SidebarItem icon="lucide:folder" label="Work" />
		<SidebarItem icon="lucide:folder" label="Home" />
	</SidebarSection>
	<SidebarSection label="Tags">
		{#snippet actions()}<button type="button" aria-label="Tag options">⋯</button>{/snippet}
		<SidebarItem icon="lucide:tag" label="Ideas" />
	</SidebarSection>
</Sidebar>
