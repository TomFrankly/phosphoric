<script lang="ts">
	import PageEditor from './PageEditor.svelte'
	import type { PageEditorHandle } from './history.svelte'

	let {
		onchange,
		onready
	}: { onchange: (doc: unknown | null, id: string) => void; onready: (handle: PageEditorHandle) => void } = $props()
	let shown = $state(true)
	/** Swaps the editor out, as a layout change across a breakpoint does. */
	export function hide() {
		shown = false
	}
</script>

{#if shown}
	<PageEditor doc={{ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }] }} {onchange} {onready} />
{/if}
