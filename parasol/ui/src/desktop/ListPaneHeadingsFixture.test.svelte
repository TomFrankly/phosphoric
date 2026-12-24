<script lang="ts">
	import ListPane from './ListPane.svelte'

	let { selected = $bindable<string | null>(null), onopen }: { selected?: string | null; onopen?: (item: string) => void } = $props()
	const items = ['#Notes', 'a', 'b', '#Attachments', 'c']
</script>

<ListPane {items} key={(x) => x} bind:selected label="Notes" autoSelect heading={(x) => (x.startsWith('#') ? x.slice(1) : null)} onopen={(x) => onopen?.(x)}>
	{#snippet row(x)}<span>{x}</span>{/snippet}
</ListPane>
<output data-testid="selected">{selected}</output>
