<script lang="ts">
	let { labelMax }: { labelMax?: string } = $props()
	import DetailFields from './DetailFields.svelte'
	import DetailFieldsGroup from './DetailFieldsGroup.svelte'
</script>

<DetailFieldsGroup gap="1rem" {labelMax}>
	<DetailFields fields={[{ label: 'Status', value: 'Published' }]} />
	<DetailFields fields={[{ label: 'Featured image', value: 'cover.jpg' }]} title="Summary" />
</DetailFieldsGroup>
