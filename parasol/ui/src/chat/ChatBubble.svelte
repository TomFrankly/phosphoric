<!--
  A question in an LLM chat (or your own message in a two-person chat): a bubble on the end side,
  monochrome in every theme (the muted surface mixed halfway to the page, so it reads as a
  quiet fill rather than a control; never the accent), its text as typed (line breaks
  kept). A theme with outlined bubbles (effects: --parasol-fx-bubble-bg / -edge) draws a thin line
  instead of the fill. `side="start"` puts it on the other side, for the other person.

  `attachments` draws the files sent with it above the bubble, on the same side (ChatAttachment
  tiles or chips); a message of only files has no text, so the bubble is left out.

  `actions` is the bubble's own row under it (ChatActions align="end": Copy, Rewind), shown while
  the bubble is pointed at or holds focus, and always on a touch screen.

    <ChatBubble>
      {turn.question}
      {#snippet actions()}<ChatActions align="end" copy={turn.question} onrewind={() => rewind(turn)} />{/snippet}
    </ChatBubble>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'

	let {
		side = 'end',
		class: cls = '',
		children,
		attachments,
		actions,
	}: {
		/** `end` for your own message; `start` puts it on the other side, for the other person. Default: 'end'. */
		side?: 'end' | 'start'
		/** Classes added to the bubble. */
		class?: string
		/** The message's text, shown as typed with its line breaks. Left out, no bubble (a message of only files). */
		children?: Snippet
		/** Files sent with the message, above the bubble. */
		attachments?: Snippet
		/** A row of actions under the bubble, shown on hover and focus. */
		actions?: Snippet
	} = $props()
</script>

<div
	class="chat-ask"
	data-side={side}>
	{#if attachments}
		<div
			class="chat-ask-files"
			data-side={side}
			data-chat-bubble-files="">
			{@render attachments()}
		</div>
	{/if}
	{#if children}
		<div
			class="chat-bubble {cls}"
			data-side={side}
			data-selectable=""
			data-chat-bubble="">{@render children()}</div>
	{/if}
	{#if actions}
		<div
			class="chat-ask-actions"
			data-chat-ask-actions="">
			{@render actions()}
		</div>
	{/if}
</div>

<style>
	.chat-ask {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		margin: 0 0 var(--parasol-gap);
	}
	.chat-ask[data-side='start'] {
		align-items: flex-start;
	}
	.chat-ask-files {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 6px;
		max-width: 84%;
		margin-bottom: 6px;
	}
	.chat-ask-files:empty {
		display: none;
	}
	.chat-ask-files[data-side='start'] {
		justify-content: flex-start;
	}
	.chat-bubble {
		width: fit-content;
		max-width: 84%;
		padding: var(--parasol-gap) var(--parasol-inset);
		border-radius: var(--radius-xl) var(--radius-xl) var(--radius-sm) var(--radius-xl);
		background: var(--parasol-fx-bubble-bg, var(--parasol-ai-bubble));
		box-shadow: inset 0 0 0 1px var(--parasol-fx-bubble-edge, transparent);
		color: var(--foreground);
		font-size: var(--parasol-type-body);
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		user-select: text; /* select-ok: a message is content (rule 107) */
	}
	.chat-bubble[data-side='start'] {
		border-radius: var(--radius-xl) var(--radius-xl) var(--radius-xl) var(--radius-sm);
	}
	/* The bubble's actions: there while the bubble is pointed at or holds focus. */
	.chat-ask-actions {
		opacity: 0;
		transition: opacity var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.chat-ask:hover .chat-ask-actions,
	.chat-ask:focus-within .chat-ask-actions {
		opacity: 1;
	}
	@media (hover: none) {
		.chat-ask-actions {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chat-ask-actions {
			transition: none;
		}
	}
</style>
