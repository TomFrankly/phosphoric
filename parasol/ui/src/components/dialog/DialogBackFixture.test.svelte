<!-- A dialog that holds what was typed, and one opened over it, for the browser's Back. -->
<script lang="ts">
	import * as Dialog from './index'

	let { at }: { at: { outer: boolean; inner: boolean; typed: string; innerTyped: string } } = $props()
</script>

<Dialog.Root bind:open={at.outer} unsaved={() => at.typed !== ''}>
	<Dialog.Content growCard={false} data-testid="outer">
		<Dialog.Title>Feedback</Dialog.Title>
		<input data-testid="field" bind:value={at.typed} />
		<Dialog.Root bind:open={at.inner} unsaved={() => at.innerTyped !== ''}>
			<Dialog.Content growCard={false} data-testid="inner">
				<Dialog.Title>Details</Dialog.Title>
				<input data-testid="inner-field" bind:value={at.innerTyped} />
			</Dialog.Content>
		</Dialog.Root>
	</Dialog.Content>
</Dialog.Root>
