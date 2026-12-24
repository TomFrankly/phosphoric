<script lang="ts">
	import DetailSection from './DetailSection.svelte'

	let { withActions = false }: { withActions?: boolean } = $props()
</script>

{#if withActions}
	<DetailSection title="Order">
		{#snippet actions()}<button type="button" data-testid="open">Open</button>{/snippet}
		<p data-testid="body">Body</p>
	</DetailSection>
{:else}
	<DetailSection title="Order"><p data-testid="body">Body</p></DetailSection>
{/if}
