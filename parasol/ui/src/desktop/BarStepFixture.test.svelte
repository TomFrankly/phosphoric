<script lang="ts">
	import PageHeader from './PageHeader.svelte'
	import ListToolbar from './ListToolbar.svelte'
	import BarButton from './BarButton.svelte'
	import SegmentedControl from './SegmentedControl.svelte'

	let { step = 0, where = 'header' }: { step?: number; where?: 'header' | 'toolbar' | 'none' } = $props()
	let mode = $state('table')
	const MODES = [
		{ value: 'table', label: 'Table view', short: 'Table', icon: 'lucide:table-2' as const },
		{ value: 'list', label: 'List view', short: 'List', icon: 'lucide:list' as const },
	]
</script>

{#snippet parts(s: number)}
	<span data-testid="seen">{s}</span>
	<SegmentedControl label="Layout" bind:value={mode} options={MODES} />
	<BarButton icon="lucide:download" label="Download invoices" short="Download" />
	<BarButton icon="lucide:plus" label="New invoice" variant="default" primary />
{/snippet}

{#if where === 'header'}
	<PageHeader title="Billing" {step}>
		{#snippet actions(s)}{@render parts(s)}{/snippet}
	</PageHeader>
{:else if where === 'toolbar'}
	<ListToolbar {step}>
		{#snippet children(s)}{@render parts(s)}{/snippet}
	</ListToolbar>
{:else}
	{@render parts(0)}
{/if}
