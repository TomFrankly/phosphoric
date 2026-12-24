<!--
  The quiet row under a finished answer: Copy (the kit CopyButton), Ask again when it is the
  newest answer, and any of the app's own buttons after them. Under a question (ChatBubble's
  `actions`, `align="end"`): Copy and Rewind, which takes the chat back to before this question. Ghost 24px icon buttons, each with
  a tooltip (rule 23); the row's first icon lines up with the answer's text.

    <ChatActions copy={turn.answer} onagain={last ? () => again(turn) : undefined}>
      <Button …>Add to page</Button>
    </ChatActions>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { Button } from '../components/button'
	import { CopyButton } from '../components/copy-button'
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from '../desktop/shellTooltip.svelte'

	let {
		copy,
		onagain,
		againLabel = 'Ask again',
		onrewind,
		rewindLabel = 'Rewind to here',
		align = 'start',
		class: cls = '',
		children,
	}: {
		/** The text Copy puts on the clipboard (the answer's Markdown). Left out, no Copy. */
		copy?: string | (() => string)
		/** Shows Ask again. */
		onagain?: () => void
		/** The Ask again button's label and tooltip. Default: 'Ask again'. */
		againLabel?: string
		/** Shows Rewind: the app drops this turn and the ones after it, and puts the question back in the composer. */
		onrewind?: () => void
		/** The Rewind button's label and tooltip. Default: 'Rewind to here'. */
		rewindLabel?: string
		/** `end` lines the row up under a question bubble. */
		align?: 'start' | 'end'
		/** Classes added to the row. */
		class?: string
		/** The app's own buttons, after Copy, Ask again and Rewind. */
		children?: Snippet
	} = $props()
</script>

<div
	class="chat-actions {cls}"
	data-align={align}
	data-chat-actions="">
	{#if copy !== undefined}
		<CopyButton
			text={copy}
			size="icon-xs"
			class="text-muted-foreground"
			data-chat-copy="" />
	{/if}
	{#if onagain}
		<Button
			variant="ghost"
			size="icon-xs"
			class="text-muted-foreground"
			aria-label={againLabel}
			data-chat-again=""
			{@attach shellTooltip(againLabel)}
			onclick={onagain}>
			<ParasolIcon name="lucide:rotate-ccw" />
		</Button>
	{/if}
	{#if onrewind}
		<Button
			variant="ghost"
			size="icon-xs"
			class="text-muted-foreground"
			aria-label={rewindLabel}
			data-chat-rewind=""
			{@attach shellTooltip(rewindLabel)}
			onclick={onrewind}>
			<ParasolIcon name="lucide:undo-2" />
		</Button>
	{/if}
	{@render children?.()}
</div>

<style>
	.chat-actions {
		display: flex;
		align-items: center;
		gap: 2px;
		margin: var(--parasol-gap) 0 0 -6px;
	}
	.chat-actions[data-align='end'] {
		justify-content: flex-end;
		margin: 2px 0 0;
	}
</style>
