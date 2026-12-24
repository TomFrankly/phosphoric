<!-- WritingMenu in an open ⋯ menu, its submenu open, for writing.test.ts. -->
<script lang="ts">
	import * as DropdownMenu from '../dropdown-menu'
	import WritingMenu from './writing-menu.svelte'
	let { onteleprompter, onsettings, paper: startPaper = false }: { onteleprompter?: () => void; onsettings?: () => void; paper?: boolean } = $props()
	let open = $state(true)
	let sub = $state(true)
	// svelte-ignore state_referenced_locally
	let paper = $state(startPaper)
	let hemingway = $state(false)
</script>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Trigger>More</DropdownMenu.Trigger>
	<DropdownMenu.Content>
		<WritingMenu bind:open={sub} bind:paper bind:hemingway {onteleprompter} {onsettings} shortcuts={{ paper: 'Mod+Shift+P' }} />
	</DropdownMenu.Content>
</DropdownMenu.Root>
<output data-testid="state">{paper ? 'paper' : ''} {hemingway ? 'hemingway' : ''}</output>
