<script lang="ts">
	import DetailFields, { type DetailField } from './DetailFields.svelte'

	let { onedit }: { onedit?: (field: DetailField) => void } = $props()
	let editing = $state<string | null>(null)
	const fields: DetailField[] = [
		{ key: 'name', label: 'Name', value: 'Mocha', editable: true, testid: 'edit-name' },
		{ key: 'site', label: 'Site', value: 'example.com', live: true, editable: true, testid: 'edit-site' },
		{ key: 'done', label: 'Done', live: true },
		{ key: 'due', label: 'Due', editable: true, empty: true, marked: true },
		{ key: 'kind', label: 'Kind', value: 'special-attack', slug: true },
	]
</script>

<DetailFields {fields} {editing} onedit={(f) => ((editing = f.key ?? null), onedit?.(f))}>
	{#snippet value(f)}
		{#if f.key === 'site'}<a href="https://example.com">{f.value}</a>{:else if f.key === 'done'}<input type="checkbox" aria-label="Done" />{:else}{f.value}{/if}
	{/snippet}
	<!-- An editor as apps write them: Esc drops the edit, and so does leaving the field. -->
	{#snippet editor(f)}<input data-testid="editor" aria-label={f.label} value={f.value} onkeydown={(e) => e.key === 'Escape' && (editing = null)} onblur={() => (editing = null)} />{/snippet}
</DetailFields>
