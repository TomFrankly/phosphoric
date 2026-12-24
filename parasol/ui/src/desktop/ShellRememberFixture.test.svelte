<script lang="ts">
	import { untrack } from 'svelte'
	import DesktopShell from './DesktopShell.svelte'
	import DockPane from './DockPane.svelte'
	import MasterDetail from './MasterDetail.svelte'
	import Sidebar from './Sidebar.svelte'
	import type { SidebarMode } from './sidebar'

	let { embedded = false, remember, listWidth }: { embedded?: boolean; remember?: boolean; listWidth?: number } = $props()
	let mode = $state<SidebarMode>()
	let size = $state(untrack(() => listWidth))
</script>

<DesktopShell {embedded} {remember}>
	{#snippet sidebar()}<Sidebar id="fixture" title="App" width={240} collapse="hidden" bind:mode></Sidebar>{/snippet}
	<MasterDetail id="fixture" bind:size defaultSize={320}>
		{#snippet list()}<p>list</p>{/snippet}
		{#snippet detail()}<p>detail</p>{/snippet}
	</MasterDetail>
	<output data-testid="layout">{mode} {size}</output>
	<DockPane id="fixture" side="end" label="Inspector width"><p>inspector</p></DockPane>
</DesktopShell>
