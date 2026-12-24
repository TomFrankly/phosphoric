<!-- Page rows as Notion's sidebar draws them, for sidebarPages.test.ts: every page can be expanded, + adds a page inside. -->
<script lang="ts">
	import Sidebar from './Sidebar.svelte'
	import SidebarItem from './SidebarItem.svelte'
	import SidebarSection from './SidebarSection.svelte'

	let { went = [], added = [], kids = false, mode = 'open' }: { went?: string[]; added?: string[]; kids?: boolean; mode?: 'open' | 'rail' } = $props()
	let open = $state(false)
</script>

<Sidebar title="Pages" {mode}>
	<SidebarSection>
		<SidebarItem icon="lucide:file-text" label="Notes" onclick={() => went.push('notes')} bind:expanded={open} empty="No pages inside" add={{ label: 'Add a page inside', onclick: () => added.push('notes'), testid: 'add-notes' }} children={kids ? nested : undefined} />
		<SidebarItem icon="lucide:file-text" label="Plain" onclick={() => went.push('plain')} />
	</SidebarSection>
</Sidebar>

{#snippet nested()}
	<SidebarItem icon="lucide:file-text" label="Inside" onclick={() => went.push('inside')} />
{/snippet}
<p data-testid="open-now">{open}</p>
