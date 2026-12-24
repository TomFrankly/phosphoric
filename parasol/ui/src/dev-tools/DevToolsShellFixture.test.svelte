<script lang="ts">
	import { untrack } from 'svelte'
	import DevToolsShell from './DevToolsShell.svelte'
	import DevToolbar from './DevToolbar.svelte'
	import type { DevToolsEntry } from './dev-tools'

	let { lone = false, current = null, onpopout }: { lone?: boolean; current?: string | null; onpopout?: (id: string) => void } = $props()
	const tools: DevToolsEntry[] = [
		{ id: 'actions', title: 'Action registry', group: 'App', keywords: ['shortcuts'] },
		{ id: 'doc', title: 'Document', group: 'Editor' },
		{ id: 'rows', title: 'Rows', group: 'Data' },
	]
	let open = $state(untrack(() => current))
	let closed = $state(0)
</script>

<DevToolsShell {tools} groups={['Editor', 'Data', 'App']} bind:current={open} {lone} {onpopout} onclose={() => closed++}>
	{#snippet page(tool)}
		<DevToolbar>
			{#snippet children()}<button type="button" data-testid="page-tool-button">Refresh {tool.title}</button>{/snippet}
		</DevToolbar>
		<p data-testid="page-body">{tool.title} page</p>
	{/snippet}
</DevToolsShell>
<output data-testid="closed">{closed}</output>
