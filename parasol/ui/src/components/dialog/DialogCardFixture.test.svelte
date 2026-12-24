<script lang="ts">
	import * as Dialog from './index'

	let {
		open = $bindable(true),
		returnTo = null,
		onOpenChange,
	}: {
		open?: boolean
		returnTo?: HTMLElement | null
		onOpenChange?: (open: boolean) => void
	} = $props()
</script>

<!-- The popup's floating layer: kit portals land here, next to the app's menus. -->
<div data-parasol-floating-layer>
	<button
		type="button"
		data-testid="menu-item">Menu item</button>
</div>
<Dialog.Root
	bind:open
	{onOpenChange}>
	<Dialog.Content
		placement="card"
		look="parasol"
		variant="confirm"
		showCloseButton={false}
		growCard={false}
		returnFocus={() => returnTo}
		data-testid="content">
		<Dialog.Title>Archive Flow?</Dialog.Title>
		<Dialog.Description>You can restore it from Settings.</Dialog.Description>
		<Dialog.Footer data-testid="footer">
			<button type="button">Cancel</button>
			<button type="button">Archive</button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
