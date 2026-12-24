<script lang="ts">
	import DesktopShell from './DesktopShell.svelte'
	import MasterDetail from './MasterDetail.svelte'
	import Sidebar from './Sidebar.svelte'

	let pushed = $state(false)
	let open = $state(false)
	/** Opens a note straight from home: the page and its detail in one go. */
	export const openNote = () => ((pushed = true), (open = true))
	export const screens = () => ({ pushed, open })
</script>

<DesktopShell fill="window" stack bind:pushed>
	{#snippet sidebar()}<Sidebar title="Notes"></Sidebar>{/snippet}
	<MasterDetail bind:open stackBelow={100000}>
		{#snippet list()}<p>List</p>{/snippet}
		{#snippet detail()}<p>Note</p>{/snippet}
	</MasterDetail>
</DesktopShell>
