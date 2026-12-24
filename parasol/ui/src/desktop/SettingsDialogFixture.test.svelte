<script lang="ts">
	import SettingsDialog from './SettingsDialog.svelte'
	import SettingRow from './SettingRow.svelte'

	const pages = [
		{ id: 'appearance', label: 'Appearance', keywords: ['Theme'] },
		{ id: 'writing', label: 'Writing', keywords: ['Full screen'] },
	]
	let open = $state(true)
	let page = $state<string | null>(null)
</script>

<SettingsDialog bind:open bind:page {pages}>
	{#snippet content(p)}
		<SettingRow label="{p.label} one"><button type="button">A</button></SettingRow>
		<SettingRow label="{p.label} two"><button type="button">B</button></SettingRow>
	{/snippet}
</SettingsDialog>
