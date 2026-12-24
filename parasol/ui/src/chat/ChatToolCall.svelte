<!--
  A tool the model used, in the answer's flow: one quiet line with the tool's icon, its name, a
  short summary of what it did and where it stands (a spinner while it runs, a check, or a cross
  when it failed). When it has details (`children`: the input and result, as text or a
  ChatMarkdown), the line is a disclosure button that opens them below. A spinner keeps turning
  under reduced motion (rule 74: a frozen spinner reads as a hang).

    <ChatToolCall name="Web search" summary="“svelte 5 snippets”" status="done">
      <ChatMarkdown text={result} />
    </ChatToolCall>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import ParasolIcon from '../icon.svelte'
	import type { IconName } from '../icons'
	import type { ChatToolStatus } from './types'

	let {
		name,
		summary,
		status = 'done',
		icon = 'lucide:wrench' as IconName,
		open = $bindable(false),
		class: cls = '',
		children,
	}: {
		/** The tool, as words ("Web search", "Read file"). */
		name: string
		/** What it did, in a few words. */
		summary?: string
		/** Where it stands: a spinner while `running`, a check when `done`, a cross when `failed`. Default: 'done'. */
		status?: ChatToolStatus
		/** The tool's icon. Default: a wrench. */
		icon?: IconName
		/** Whether the details show. */
		open?: boolean
		/** Classes added to the line's wrapper. */
		class?: string
		/** The details (input, result). Left out, the line isn't a button. */
		children?: Snippet
	} = $props()

	const statusLabel = $derived(status === 'running' ? 'Running' : status === 'failed' ? 'Failed' : 'Done')
	const id = `chat-tool-${Math.random().toString(36).slice(2, 9)}`
</script>

{#snippet line()}
	<ParasolIcon
		name={icon}
		class="size-3.5 shrink-0" />
	<span class="chat-tool-name">{name}</span>
	{#if summary}<span class="chat-tool-summary">{summary}</span>{/if}
	<span
		class="chat-tool-state"
		data-status={status}>
		{#if status === 'running'}
			<ParasolIcon
				name="lucide:loader-circle"
				class="chat-tool-spin size-3.5" />
		{:else if status === 'failed'}
			<ParasolIcon
				name="lucide:circle-x"
				class="size-3.5" />
		{:else}
			<ParasolIcon
				name="lucide:check"
				class="size-3.5" />
		{/if}
		<span class="sr-only">{statusLabel}</span>
	</span>
	{#if children}
		<ParasolIcon
			name="lucide:chevron-right"
			class="chat-tool-chevron size-3.5 shrink-0" />
	{/if}
{/snippet}

<div
	class="chat-tool {cls}"
	data-status={status}
	data-open={open || undefined}
	data-chat-tool={name}>
	{#if children}
		<button
			type="button"
			class="chat-tool-line parasol-focus"
			aria-expanded={open}
			aria-controls={id}
			onclick={() => (open = !open)}>{@render line()}</button>
		{#if open}
			<div
				class="chat-tool-body"
				{id}
				data-selectable="">
				{@render children()}
			</div>
		{/if}
	{:else}
		<div class="chat-tool-line">{@render line()}</div>
	{/if}
</div>

<style>
	.chat-tool {
		margin: 0 0 var(--parasol-gap);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	/* button-ok: a disclosure line inside the answer's text, not a kit Button */
	.chat-tool-line {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		max-width: 100%;
		min-height: 1.5rem;
		margin-left: -6px;
		padding: 2px 6px;
		border-radius: var(--parasol-radius-6);
		color: inherit;
		text-align: left;
	}
	button.chat-tool-line {
		cursor: pointer;
		transition: background-color var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	@media (hover: hover) {
		button.chat-tool-line:hover {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
	}
	.chat-tool-name {
		flex: none;
		font-weight: 500;
		color: var(--foreground);
	}
	.chat-tool-summary {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chat-tool-state {
		display: inline-flex;
		flex: none;
	}
	.chat-tool-state[data-status='failed'] {
		color: var(--destructive-text);
	}
	.chat-tool :global(.chat-tool-chevron) {
		transition: rotate var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.chat-tool[data-open] :global(.chat-tool-chevron) {
		rotate: 90deg;
	}
	.chat-tool :global(.chat-tool-spin) {
		animation: chat-tool-spin 0.9s linear infinite;
	}
	@keyframes chat-tool-spin {
		to {
			rotate: 360deg;
		}
	}
	.chat-tool-body {
		margin-top: 4px;
		padding: var(--parasol-gap) var(--parasol-inset);
		border-radius: var(--radius-lg);
		background: var(--parasol-code-bg);
		box-shadow: inset 0 0 0 1px var(--parasol-code-edge);
		color: var(--foreground);
		max-height: 16rem;
		overflow: auto;
		overscroll-behavior: none;
	}
</style>
