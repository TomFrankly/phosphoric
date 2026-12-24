<script lang="ts">
	import { untrack } from 'svelte'
	import MasterDetail from './MasterDetail.svelte'
	import { provideSidebarLink } from './sidebar-link.svelte'

	let { inShell = true, history }: { inShell?: boolean; history?: boolean } = $props()
	// A full-window shell's link: its pushes are history entries.
	const link = provideSidebarLink()
	link.history = untrack(() => inShell)
	let open = $state(false)
	export const setOpen = (on: boolean) => (open = on)
	export const isOpen = () => open
</script>

<MasterDetail bind:open stackBelow={100000} {history}>
	{#snippet list()}<p>List</p>{/snippet}
	{#snippet detail()}<p>Detail</p>{/snippet}
</MasterDetail>
