<script lang="ts">
	import * as Dialog from './index'

	let {
		destructive = false,
		undoable = false,
		field = false,
		onconfirm,
		oncancel,
	}: {
		destructive?: boolean
		undoable?: boolean
		field?: boolean
		onconfirm?: () => void
		oncancel?: () => void
	} = $props()
</script>

<Dialog.Root open>
	<Dialog.Content
		placement="card"
		look="parasol"
		variant="confirm"
		showCloseButton={false}
		growCard={false}
		data-testid="content">
		<Dialog.Title>Discard 1 draft?</Dialog.Title>
		<Dialog.Description>You can undo this for a few seconds.</Dialog.Description>
		{#if field}
			<input
				data-testid="field"
				aria-label="Name" />
			<textarea
				data-testid="area"
				aria-label="Notes"></textarea>
		{/if}
		<Dialog.Footer data-testid="footer">
			<button
				type="button"
				data-testid="extra">Extra</button>
			<Dialog.Cancel
				data-testid="cancel"
				onclick={oncancel} />
			<Dialog.Action
				data-testid="primary"
				{destructive}
				{undoable}
				onclick={onconfirm}>Discard all</Dialog.Action>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
