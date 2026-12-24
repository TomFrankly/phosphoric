<script lang="ts">
	import * as Drawer from './index'

	let {
		open = $bindable(true),
		expanded = $bindable(false),
		onOpenChange,
		unsaved,
	}: {
		open?: boolean
		expanded?: boolean
		onOpenChange?: (open: boolean) => void
		unsaved?: boolean | (() => boolean)
	} = $props()
</script>

<button type="button" data-testid="opener" onclick={() => (open = true)}>Open</button>

<Drawer.Root bind:open {onOpenChange} {unsaved}>
	<Drawer.Content bind:expanded growCard={false} data-testid="content">
		<Drawer.Header data-testid="header">
			<Drawer.Title>Playlists</Drawer.Title>
			<button type="button" data-testid="header-button">Sort</button>
		</Drawer.Header>
		<Drawer.Body data-testid="body">
			{#each Array.from({ length: 30 }, (_, i) => i + 1) as n (n)}
				<p>Song {n}</p>
			{/each}
		</Drawer.Body>
		<Drawer.Footer>
			<Drawer.Close data-testid="close">Done</Drawer.Close>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>
