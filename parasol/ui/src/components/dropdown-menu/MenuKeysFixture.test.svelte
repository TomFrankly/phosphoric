<script lang="ts">
	import * as DropdownMenu from './index.js'
	let { rows, onpick, quickPick = false, filterable = false }: { rows: string[]; onpick: (row: string) => void; quickPick?: boolean; filterable?: boolean } = $props()
	let open = $state(true)
</script>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Trigger>Menu</DropdownMenu.Trigger>
	<DropdownMenu.Content {quickPick} {filterable} data-testid="menu">
		<DropdownMenu.Label>Actions</DropdownMenu.Label>
		{#each rows as row, i (row)}
			{#if i === 2}<DropdownMenu.Separator />{/if}
			<DropdownMenu.Item onSelect={() => onpick(row)} disabled={row.startsWith('-')}>{row.replace(/^-/, '')}</DropdownMenu.Item>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>
<p>open: {open}</p>
