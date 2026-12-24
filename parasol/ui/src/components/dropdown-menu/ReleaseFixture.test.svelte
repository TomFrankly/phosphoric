<script lang="ts">
	import * as DropdownMenu from './index.js'
	let { onselect }: { onselect: () => void } = $props()
	let open = $state(true)
</script>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Trigger>Menu</DropdownMenu.Trigger>
	<DropdownMenu.Content>
		<DropdownMenu.Item onSelect={onselect} data-testid="duplicate">Duplicate</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
