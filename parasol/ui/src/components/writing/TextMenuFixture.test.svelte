<!-- TextMenu in an open ⋯ menu, for page-text.test.ts. -->
<script lang="ts">
	import * as DropdownMenu from '../dropdown-menu'
	import TextMenu from './text-menu.svelte'
	import type { PageTextStore } from './setting.svelte'
	let { id, store }: { id: string; store?: PageTextStore } = $props()
	let open = $state(true)
</script>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Trigger>More</DropdownMenu.Trigger>
	<DropdownMenu.Content>
		<TextMenu {id} {store} />
	</DropdownMenu.Content>
</DropdownMenu.Root>
