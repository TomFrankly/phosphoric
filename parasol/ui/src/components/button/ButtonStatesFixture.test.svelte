<script lang="ts">
	import { Button, type ButtonStatus } from './index.js'
	import { BarButton } from '../../desktop'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import * as DropdownMenu from '../dropdown-menu/index.js'

	let {
		status = 'idle',
		reason,
		onclick = () => {},
		onremove = () => {},
		onselect = () => {},
		menu = false,
	}: {
		status?: ButtonStatus
		reason?: string
		onclick?: () => void
		onremove?: () => void
		onselect?: () => void
		menu?: boolean
	} = $props()
</script>

<Button data-testid="save" {status} pendingLabel="Saving…" doneLabel="Saved" {onclick}>Save changes</Button>
<Button data-testid="export" disabledReason={reason} {onclick}>Export</Button>
<Button data-testid="icon" size="icon-sm" aria-label="Share" disabledReason={reason} {@attach shellTooltip('Share')}>S</Button>
<BarButton data-testid="bar" icon="lucide:download" label="Download" labels="hide" disabledReason={reason} />
<Button data-testid="delete" variant="destructive" holdToConfirm onclick={onremove}>Hold to delete</Button>

{#if menu}
	<DropdownMenu.Root open>
		<DropdownMenu.Trigger>Menu</DropdownMenu.Trigger>
		<DropdownMenu.Content>
			<DropdownMenu.Item variant="destructive" holdToConfirm onSelect={onselect} data-testid="menu-delete">Hold to delete</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/if}
