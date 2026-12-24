<script lang="ts">
	import ListPane from './ListPane.svelte'
	import type { EdgeFade } from '../list-fade'

	let { triage = false, onopen, edgeFade = true, query }: { triage?: boolean; onopen?: (item: string, via: 'click' | 'key') => void; edgeFade?: EdgeFade; query?: string } = $props()
	let items = $state(['a', 'b', 'c', 'd'])
	const shown = $derived(query ? items.filter((x) => x.includes(query)) : items)
	let selected = $state<string | null>('b')
	export function remove(id: string) {
		items = items.filter((x) => x !== id)
	}
</script>

<ListPane items={shown} {query} key={(x) => x} bind:selected label="Mail" {triage} {onopen} {edgeFade} actions={(x) => [{ id: 'archive', label: 'Archive', icon: 'lucide:archive', keys: 'E', run: () => remove(x) }]}>
	{#snippet row(x)}<span>{x}</span>{/snippet}
</ListPane>
<input aria-label="Note" />
<output data-testid="selected">{selected}</output>
