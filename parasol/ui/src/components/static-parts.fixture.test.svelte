<script lang="ts">
	import * as Popover from './popover'
	import * as Dialog from './dialog'

	let { dialogOpen = false, onopen }: { dialogOpen?: boolean; onopen?: (e: Event) => void } = $props()
</script>

<button data-testid="before">Before</button>
<Popover.Root open>
	<Popover.ContentStatic>
		{#snippet child({ props })}
			<div {...props} data-testid="pop" class="mine" aria-label="Picker">
				<input data-testid="pop-input" />
			</div>
		{/snippet}
	</Popover.ContentStatic>
</Popover.Root>
<Dialog.Root open={dialogOpen}>
	<Dialog.Scrim>
		{#snippet child({ props })}
			<div {...props} style={undefined} data-testid="scrim"></div>
		{/snippet}
	</Dialog.Scrim>
	<Dialog.Panel onOpenAutoFocus={onopen}>
		{#snippet child({ props })}
			<div {...props} style={undefined} data-testid="panel" tabindex="-1" aria-label="Capturing">
				<button data-testid="panel-button">Inside</button>
			</div>
		{/snippet}
	</Dialog.Panel>
</Dialog.Root>
