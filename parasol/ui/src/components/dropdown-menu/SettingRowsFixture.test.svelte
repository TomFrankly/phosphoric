<script lang="ts">
	import * as DropdownMenu from './index.js'
	let { bold = $bindable(false), value, disabled = false, onclose }: { bold?: boolean; value?: string; disabled?: boolean; onclose?: () => void } = $props()
	let open = $state(true)
	$effect(() => {
		if (!open) onclose?.()
	})
</script>

{#snippet styled()}<code>NAME:</code>{/snippet}

<DropdownMenu.Root bind:open>
	<DropdownMenu.Trigger>Menu</DropdownMenu.Trigger>
	<DropdownMenu.Content>
		<DropdownMenu.CheckboxItem bind:checked={bold} indicator="switch" data-testid="bold">Bold</DropdownMenu.CheckboxItem>
		<DropdownMenu.Sub>
			<DropdownMenu.SubTrigger {value} {disabled} data-testid="names">Speaker names</DropdownMenu.SubTrigger>
			<DropdownMenu.SubContent><DropdownMenu.Item>Always</DropdownMenu.Item></DropdownMenu.SubContent>
		</DropdownMenu.Sub>
		<DropdownMenu.Sub>
			<DropdownMenu.SubTrigger value={styled} data-testid="style">Name style</DropdownMenu.SubTrigger>
			<DropdownMenu.SubContent><DropdownMenu.Item>Bracket</DropdownMenu.Item></DropdownMenu.SubContent>
		</DropdownMenu.Sub>
	</DropdownMenu.Content>
</DropdownMenu.Root>
