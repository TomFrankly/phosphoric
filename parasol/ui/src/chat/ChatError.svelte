<!--
  A turn that failed: what went wrong, said as an alert, and Retry. The message is the app's own
  words for the failure ("The connection dropped."), not a raw error.

    <ChatError message="Claude is busy right now." onretry={retry} />
-->
<script lang="ts">
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'

	let {
		message,
		onretry,
		retryLabel = 'Retry',
		class: cls = '',
	}: {
		/** What went wrong, in the app's own words ("The connection dropped."), not a raw error. */
		message: string
		/** Shows Retry. */
		onretry?: () => void
		/** The Retry button's text. Default: 'Retry'. */
		retryLabel?: string
		/** Classes added to the alert. */
		class?: string
	} = $props()
</script>

<div
	class="chat-error {cls}"
	data-chat-error="">
	<div
		class="chat-error-line"
		role="alert">
		<ParasolIcon
			name="lucide:circle-alert"
			class="mt-0.5 size-3.5 shrink-0" />
		<span>{message}</span>
	</div>
	{#if onretry}
		<Button
			variant="secondary"
			size="sm"
			data-chat-retry=""
			onclick={onretry}>{retryLabel}</Button>
	{/if}
</div>

<style>
	.chat-error-line {
		display: flex;
		gap: 6px;
		margin-bottom: var(--parasol-gap);
		font-size: var(--parasol-type-body);
		line-height: 1.45;
		color: var(--destructive-text);
	}
</style>
