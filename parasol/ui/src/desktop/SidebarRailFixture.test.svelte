<script lang="ts">
	import Sidebar from './Sidebar.svelte'
	import SidebarItem from './SidebarItem.svelte'
	import SidebarSection from './SidebarSection.svelte'

	let { went = $bindable<string[]>([]) }: { went?: string[] } = $props()
	let mode = $state<'open' | 'rail'>('rail')
</script>

<Sidebar title="Mail" bind:mode>
	<SidebarSection>
	<SidebarItem icon="lucide:mail" label="Inbox" menuLabel="All inboxes" onclick={() => went.push('inbox')}>
		<SidebarItem icon="lucide:user" label="Personal" onclick={() => went.push('personal')} />
		<SidebarItem icon="lucide:folder" label="Work" active onclick={() => went.push('work')} />
	</SidebarItem>
	<SidebarItem icon="lucide:folder" label="Folders">
		<SidebarItem icon="lucide:folder" label="Clients" onclick={() => went.push('clients')} />
	</SidebarItem>
	</SidebarSection>
</Sidebar>
