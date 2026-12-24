<!--
  Recipe: Select, DropdownMenu and ContextMenu, which take Bits UI's props (`type="single"`, the
  `child` snippet) plus the kit's own. RECIPES.md quotes it.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { ListRow } from '@parasolui/ui/desktop'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Select from '@parasolui/ui/select'

	const PRIORITIES = [
		{ value: 'low', label: 'Low' },
		{ value: 'high', label: 'High' },
	]
	let priority = $state('low')
	let sort = $state('date')
	const files = [
		{ id: 'a', name: 'Report.pdf' },
		{ id: 'b', name: 'Budget.xlsx' },
	]
	let menuFor = $state<string | undefined>()
	let renaming = $state<string | undefined>()
</script>

<Select.Root type="single" bind:value={priority}>
	<Select.Trigger size="sm" aria-label="Priority">{PRIORITIES.find((p) => p.value === priority)?.label}</Select.Trigger>
	<Select.Content>
		{#each PRIORITIES as p (p.value)}<Select.Item value={p.value} label={p.label} />{/each}
	</Select.Content>
</Select.Root>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}<Button {...props} size="sm" variant="ghost">Sort</Button>{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="start" class="min-w-40">
		<DropdownMenu.RadioGroup bind:value={sort}>
			<DropdownMenu.RadioItem value="date">Date</DropdownMenu.RadioItem>
			<DropdownMenu.RadioItem value="name">Name</DropdownMenu.RadioItem>
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<!-- One menu for the whole list: Root's `value` is the `value` of the row it was opened on. -->
<ContextMenu.Root bind:value={() => menuFor, (v) => (menuFor = v as string | undefined)}>
	{#each files as f (f.id)}
		<ContextMenu.Trigger value={f.id}>
			{#snippet child({ props })}<div {...props} class="w-full flex-1"><ListRow title={f.name} /></div>{/snippet}
		</ContextMenu.Trigger>
	{/each}
	<ContextMenu.Content class="min-w-40">
		<ContextMenu.Item onSelect={() => (renaming = menuFor)}><ParasolIcon name="lucide:pencil" />Rename</ContextMenu.Item>
	</ContextMenu.Content>
</ContextMenu.Root>
