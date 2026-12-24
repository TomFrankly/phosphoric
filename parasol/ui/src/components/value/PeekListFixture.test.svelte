<!-- For hover-peek.test.ts: many chips, each in a HoverPeek, as a page's long relation draws them. -->
<script lang="ts">
	import HoverPeek from './hover-peek.svelte'
	import RefChip from './ref-chip.svelte'
	let { count }: { count: number } = $props()
</script>

{#each Array.from({ length: count }, (_, i) => i) as i (i)}
	{#snippet chip()}<RefChip label={`Ref ${i}`} onopen={() => {}} />{/snippet}
	<HoverPeek children={chip}>
		{#snippet peek()}<span data-testid="peek-card">Card {i}</span>{/snippet}
	</HoverPeek>
{/each}
