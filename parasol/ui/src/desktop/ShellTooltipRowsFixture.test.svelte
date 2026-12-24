<script lang="ts">
	import { fadeTruncate } from '../fade-truncate'
	import { shellTooltip } from './shellTooltip.svelte'

	let { rows }: { rows: { id: string; title: string }[] } = $props()
</script>

{#each rows as row (row.id)}
	<div class="row"><span class="dv-title-text" {@attach fadeTruncate()} {@attach shellTooltip({ text: row.title, truncated: true })}>{row.title}</span></div>
{/each}
