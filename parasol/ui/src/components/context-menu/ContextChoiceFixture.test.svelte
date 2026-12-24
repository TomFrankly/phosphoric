<script lang="ts">
	import * as ContextMenu from './index.js'
	let { onclose }: { onclose?: () => void } = $props()
	let at = $state<{ at: { x: number; y: number } } | null>(null)
	let subOpen = $state(true)
	let align = $state('left')
	let header = $state(false)
	let opener = $state<HTMLButtonElement | null>(null)
	$effect(() => {
		if (!opener) return
		opener.focus()
		at = { at: { x: 10, y: 10 } }
	})
</script>

<!-- button-ok: a test fixture's stand-in for the area the menu opens on -->
<button bind:this={opener} data-testid="area">Area</button>
<ContextMenu.Root onOpenChange={(open) => !open && onclose?.()}>
	<ContextMenu.Open {at} />
	<ContextMenu.Content data-testid="menu">
		<ContextMenu.CheckboxItem bind:checked={header} data-testid="header">Header row</ContextMenu.CheckboxItem>
		<ContextMenu.Sub bind:open={subOpen}>
			<ContextMenu.SubTrigger data-testid="align">Align</ContextMenu.SubTrigger>
			<ContextMenu.SubContent>
				<ContextMenu.RadioGroup bind:value={align}>
					<ContextMenu.RadioItem value="left" data-testid="align-left">Left</ContextMenu.RadioItem>
					<ContextMenu.RadioItem value="center" data-testid="align-center">Center</ContextMenu.RadioItem>
				</ContextMenu.RadioGroup>
			</ContextMenu.SubContent>
		</ContextMenu.Sub>
	</ContextMenu.Content>
</ContextMenu.Root>
