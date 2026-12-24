<!-- TableOfContentsMenu in an open ⋯ menu, its submenu open, for table-of-contents.test.ts. -->
<script lang="ts">
	import * as DropdownMenu from '../dropdown-menu'
	import TableOfContentsMenu from './table-of-contents-menu.svelte'
	let open = $state(true)
	let sub = $state(true)
</script>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Trigger>More</DropdownMenu.Trigger>
	<DropdownMenu.Content>
		<TableOfContentsMenu bind:open={sub} />
	</DropdownMenu.Content>
</DropdownMenu.Root>
