<script lang="ts">
	import Sidebar from './Sidebar.svelte'
	import type { SidebarButton } from './sidebar'

	let { mode = 'open', buttons, toggleAt = 'end' }: { mode?: 'open' | 'rail'; buttons: SidebarButton[]; toggleAt?: 'start' | 'end' } = $props()
</script>

<Sidebar title="Workspace" {mode} {buttons} {toggleAt}>
	<div>Body</div>
</Sidebar>
