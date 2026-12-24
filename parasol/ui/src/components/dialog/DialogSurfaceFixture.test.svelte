<script lang="ts">
	import * as Dialog from './index'
	import * as DropdownMenu from '../dropdown-menu/index'
	import * as Sheet from '../sheet/index'

	let {
		open = $bindable(true),
		sheet = false,
		size = 'md',
		withMenu = false,
		solid = false,
		unsaved,
		onOpenChange,
		onInteractOutside,
	}: {
		open?: boolean
		sheet?: boolean
		size?: 'sm' | 'md' | 'lg'
		withMenu?: boolean
		solid?: boolean
		unsaved?: boolean | (() => boolean)
		onOpenChange?: (open: boolean) => void
		onInteractOutside?: (e: PointerEvent) => void
	} = $props()
	let menuOpen = $state(false)
</script>

<!-- Outside the dialog: a menu portaled to the page, another Canvas tile. -->
<button type="button" data-testid="outside">Outside</button>

{#snippet parts()}
	<Dialog.Header data-testid="header">
		<Dialog.Title>Rename flow</Dialog.Title>
		<Dialog.Description>The new name shows in the popup.</Dialog.Description>
	</Dialog.Header>
	<Dialog.Body data-testid="body">
		<input data-testid="field" value="Reading list" />
		{#if withMenu}
			<DropdownMenu.Root bind:open={menuOpen}>
				<DropdownMenu.Trigger data-testid="menu-trigger">Folder</DropdownMenu.Trigger>
				<DropdownMenu.Content data-testid="menu">
					<DropdownMenu.Item data-testid="menu-item">Reading</DropdownMenu.Item>
					<DropdownMenu.RadioGroup value="name">
						<DropdownMenu.RadioItem value="name" data-testid="menu-radio-name">Name</DropdownMenu.RadioItem>
						<DropdownMenu.RadioItem value="date" data-testid="menu-radio-date">Date</DropdownMenu.RadioItem>
					</DropdownMenu.RadioGroup>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
	</Dialog.Body>
	<Dialog.Footer>
		<Dialog.Cancel data-testid="cancel">Cancel</Dialog.Cancel>
		<Dialog.Action data-testid="save" onclick={() => (open = false)}>Save</Dialog.Action>
	</Dialog.Footer>
{/snippet}

<Dialog.Root bind:open {onOpenChange} {unsaved}>
	<Dialog.Trigger data-testid="trigger">Rename</Dialog.Trigger>
	{#if sheet}
		<Sheet.Content growCard={false} data-testid="content">{@render parts()}</Sheet.Content>
	{:else}
		<Dialog.Content look="surface" {size} {solid} {onInteractOutside} growCard={false} data-testid="content">{@render parts()}</Dialog.Content>
	{/if}
</Dialog.Root>
