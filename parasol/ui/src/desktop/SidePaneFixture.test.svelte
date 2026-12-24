<script lang="ts">
	/** A main area with a button and a SidePane beside it, for side-pane.svelte.test.ts. */
	import SidePane from './SidePane.svelte'

	let { state }: { state: { open: boolean } } = $props()
</script>

<main style="position: relative; display: flex">
	<div data-testid="main-area"><button data-testid="toggle" data-parasol-pane-toggle onclick={() => (state.open = !state.open)}>Right pane</button><p data-testid="text">Text</p></div>
	<SidePane bind:open={state.open} min={280} room={280} label="Right pane width">
		{#snippet children({ floating })}<button data-testid="inside">Outline</button><span data-testid="floating">{floating}</span>{/snippet}
	</SidePane>
</main>
