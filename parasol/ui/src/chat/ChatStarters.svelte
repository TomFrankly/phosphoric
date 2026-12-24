<!--
  Questions to start a new chat with: rows with an icon and the question, on one left edge with
  the heading above them (their hover fill bleeds past that edge, rule 52). Picking one asks it.

    <ChatStarters items={[{ text: 'Summarize this page', icon: 'lucide:file-text' }]} onpick={ask} />
-->
<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import type { ChatStarter } from './types'

	let {
		items,
		onpick,
		label = 'Suggestions',
		class: cls = '',
	}: {
		/** The questions, each with its text and an optional icon. */
		items: ChatStarter[]
		/** Called with a question's text when it's picked. */
		onpick: (text: string) => void
		/** The group's accessible name. */
		label?: string
		/** Classes added to the group. */
		class?: string
	} = $props()
</script>

<div
	class="chat-starters {cls}"
	role="group"
	aria-label={label}
	data-chat-starters="">
	{#each items as starter (starter.text)}
		<button
			type="button"
			class="chat-starter parasol-focus"
			data-chat-starter={starter.text}
			onclick={() => onpick(starter.text)}>
			{#if starter.icon}<ParasolIcon
					name={starter.icon}
					class="size-4 shrink-0 text-muted-foreground" />{/if}
			<span class="truncate">{starter.text}</span>
		</button>
	{/each}
</div>

<style>
	.chat-starters {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0 -0.625rem;
	}
	/* button-ok: a starter is a list row (an icon and its text, full width), not a kit Button */
	.chat-starter {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		width: 100%;
		min-height: 2.25rem;
		padding: 0.375rem 0.625rem;
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		color: var(--foreground);
		text-align: left;
		cursor: pointer;
		transition: background-color var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	@media (hover: hover) {
		.chat-starter:hover {
			background-color: var(--parasol-tone-button);
		}
	}
</style>
