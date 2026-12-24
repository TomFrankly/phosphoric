<script lang="ts">
	import * as DropdownMenu from '../dropdown-menu/index.js'
	let { menus, tone = 'white' }: { menus: 'app' | 'paper'; tone?: 'white' | 'sepia' } = $props()
</script>

<div data-parasol-paper-sheet data-parasol-paper-tone={tone} data-parasol-paper-menus={menus}>
	<DropdownMenu.Root open>
		<DropdownMenu.Trigger>On the sheet</DropdownMenu.Trigger>
		<DropdownMenu.Content data-testid="sheet-menu">
			<DropdownMenu.Item>Bold</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
</div>
<DropdownMenu.Root open>
	<DropdownMenu.Trigger>In the top bar</DropdownMenu.Trigger>
	<DropdownMenu.Content data-testid="bar-menu">
		<DropdownMenu.Item>Share</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
