<!--
  One message in a chat between people (Slack-style): an avatar, the author's name and the time on
  one line, the message under them. A run of messages from one person shows the header once:
  `continued` drops the avatar and name and keeps the time as a hover hint in the avatar's column.
  `actions` (react, reply, more) appear at the row's top-right on hover or focus. The body is the
  `children` snippet, or `text` as Markdown (ChatMarkdown).

  `density`, as a table's row height: `compact` (the default) sets messages close, as a chat does;
  `roomy` gives each one more room above and around it, for a thread of long, separate replies
  (a support ticket, comments on a post). The side padding is the page pad, and drops to a gap's
  worth when the message is narrow (under 36em, a column between a list and a side panel), so
  the text keeps the width. `padding="tight"` sets a control's inset (12px) in place of the page
  pad at any width, for a thread whose hover box sits between its pane's scrollbar gutters.

    <ChatMessage author="Ana" time="10:42" avatar="/ana.jpg" text="Shipped it **just now**." />
    <ChatMessage author="Ana" time="10:43" continued text="Tests are green." />
    <ChatMessage author="Ana" at={message.sentAt} text="…" />   (from now: "5 minutes ago", kept current)
    <ChatMessage density="roomy" author="Ana" time="10:42" text="…" />   (a support thread)
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import ChatMarkdown from './ChatMarkdown.svelte'
	import RelativeTime from '../components/value/relative-time.svelte'
	import { relativeText, type RelativeInput } from '../components/value/relative-time'

	let {
		author,
		avatar,
		time,
		datetime,
		at,
		text,
		continued = false,
		mine = false,
		density = 'compact',
		padding = 'page',
		class: cls = '',
		children,
		actions,
	}: {
		/** The author's name, shown above the message; its initial stands in for a missing avatar. */
		author: string
		/** A picture's URL. Left out, the author's initial on a quiet disc. */
		avatar?: string
		/** The time as shown ("10:42", "Yesterday"). */
		time?: string
		/** The machine-readable time for the `<time>` element. */
		datetime?: string
		/** When it was sent, shown from now ("Just now", "5 minutes ago") and kept current (RelativeTime), in place of `time`. */
		at?: RelativeInput
		/** The message as Markdown (or pass `children`). */
		text?: string
		/** Same author as the message above: no avatar or name. */
		continued?: boolean
		/** Your own message (data-mine, for an app that styles it). */
		mine?: boolean
		/** How much room each message has: `compact` (a chat) or `roomy` (a thread of long replies). */
		density?: 'compact' | 'roomy'
		/** The room between the message's edge and its avatar: the page pad (`page`, narrowing when the message is narrow) or a control's inset (`tight`). */
		padding?: 'page' | 'tight'
		/** Classes added to the message's row. */
		class?: string
		/** The message's body, in place of `text`. */
		children?: Snippet
		/** Buttons shown on hover / focus at the top-right. */
		actions?: Snippet
	} = $props()

	const initial = $derived(author.trim().charAt(0).toUpperCase() || '?')
</script>

<div
	class="chat-msg {cls}"
	data-continued={continued || undefined}
	data-mine={mine || undefined}
	data-density={density}
	data-padding={padding}
	data-chat-message="">
	<!-- The row inside is what the narrow width (a container query on the message) reaches. -->
	<div class="chat-msg-row">
		<div
			class="chat-msg-side"
			aria-hidden={continued || undefined}>
			{#if !continued}
				{#if avatar}
					<img
						class="chat-msg-avatar"
						src={avatar}
						alt="" />
				{:else}
					<span class="chat-msg-avatar chat-msg-initial">{initial}</span>
				{/if}
			{:else if at !== undefined}
				<RelativeTime
					class="chat-msg-hover-time"
					value={at} />
			{:else if time}
				<time
					class="chat-msg-hover-time"
					{datetime}>{time}</time>
			{/if}
		</div>
		<div class="chat-msg-main">
			{#if !continued}
				<div class="chat-msg-head">
					<span class="chat-msg-author">{author}</span>
					{#if at !== undefined}<RelativeTime
							class="chat-msg-time"
							value={at} />{:else if time}<time
							class="chat-msg-time"
							{datetime}>{time}</time>{/if}
				</div>
			{:else}
				{@const said = at !== undefined ? relativeText(at) : time}
				<span class="sr-only">{author}{said ? `, ${said}` : ''}</span>
			{/if}
			<div class="chat-msg-body">
				{#if children}{@render children()}{:else if text}<ChatMarkdown {text} />{/if}
			</div>
		</div>
		{#if actions}
			<div
				class="chat-msg-actions"
				data-chat-message-actions="">
				{@render actions()}
			</div>
		{/if}
	</div>
</div>

<style>
	/* The message is a container, so its row can take less side padding when it is narrow. */
	.chat-msg {
		container: parasol-chat-msg / inline-size;
		margin-top: var(--parasol-gap);
		transition: background-color var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.chat-msg[data-continued] {
		margin-top: 0;
	}
	.chat-msg-row {
		--chat-avatar: 2.25rem;
		--chat-pad-x: var(--parasol-page-pad);
		position: relative;
		display: grid;
		grid-template-columns: var(--chat-avatar) minmax(0, 1fr);
		column-gap: var(--parasol-inset);
		padding: var(--parasol-space-1-5) var(--chat-pad-x);
	}
	.chat-msg[data-continued] .chat-msg-row {
		padding-top: var(--parasol-space-0-5);
	}
	/* Roomy: each message is a reply of its own, with room above it and around its text; one from
	   the same person keeps a smaller gap, so a run still reads as theirs. */
	.chat-msg[data-density='roomy'] {
		margin-top: var(--parasol-space-4);
	}
	.chat-msg[data-density='roomy'][data-continued] {
		margin-top: var(--parasol-space-1);
	}
	.chat-msg[data-density='roomy'] .chat-msg-row {
		padding-block: var(--parasol-space-3);
	}
	.chat-msg[data-density='roomy'][data-continued] .chat-msg-row {
		padding-top: var(--parasol-space-2);
	}
	/* Narrow (a thread column between a list and a side panel): 1rem of side padding at most in
	   place of the page pad, so the text keeps its width. The em grows with the text. */
	@container parasol-chat-msg (max-width: 36em) {
		.chat-msg-row {
			--chat-pad-x: min(var(--parasol-page-pad), var(--parasol-space-4));
		}
	}
	/* Tight: a control's inset at any width, so the avatar sits close to the hover box's edge. */
	.chat-msg[data-padding='tight'] .chat-msg-row {
		--chat-pad-x: var(--parasol-space-3);
	}
	.chat-msg:focus-within {
		background: var(--parasol-tint-hover);
	}
	@media (hover: hover) {
		.chat-msg:hover {
			background: var(--parasol-tint-hover);
		}
	}
	.chat-msg-avatar {
		display: block;
		width: var(--chat-avatar);
		height: var(--chat-avatar);
		border-radius: var(--radius-lg);
		object-fit: cover;
	}
	.chat-msg-initial {
		display: grid;
		place-items: center;
		background: var(--muted);
		color: var(--muted-foreground);
		font-size: calc(var(--chat-avatar) * var(--parasol-glyph-ratio-initial));
		font-weight: 600;
	}
	/* :global, as a RelativeTime (`at`) carries these classes too. Grid, so its old and new words stack. */
	.chat-msg-side :global(.chat-msg-hover-time) {
		display: grid;
		padding-top: 3px;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		text-align: right;
		white-space: nowrap;
		opacity: 0;
		transition: opacity var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.chat-msg:hover :global(.chat-msg-hover-time),
	.chat-msg:focus-within :global(.chat-msg-hover-time) {
		opacity: 1;
	}
	.chat-msg-head {
		display: flex;
		align-items: baseline;
		gap: var(--parasol-gap);
		min-width: 0;
	}
	.chat-msg-author {
		font-size: var(--parasol-type-body);
		font-weight: 600;
		color: var(--foreground-strong);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chat-msg-head :global(.chat-msg-time) {
		flex: none;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.chat-msg-body {
		font-size: var(--parasol-type-body);
		line-height: 1.5;
		color: var(--foreground);
		overflow-wrap: anywhere;
	}
	.chat-msg-body :global(.chat-md p) {
		margin-bottom: 0.4em;
	}
	.chat-msg-actions {
		position: absolute;
		top: -14px;
		right: var(--chat-pad-x);
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: var(--radius-lg);
		background: var(--popover);
		box-shadow: var(--parasol-elevation-popover);
		opacity: 0;
		pointer-events: none;
		transition: opacity var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.chat-msg:hover .chat-msg-actions,
	.chat-msg:focus-within .chat-msg-actions {
		opacity: 1;
		pointer-events: auto;
	}
</style>
