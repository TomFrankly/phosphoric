<!--
  A "working" line: an icon, a label and three dots that pulse in turn ("Thinking", "Reading the
  page", "Ana is typing"). It is a polite status, so a screen reader hears the label once. Under
  reduced motion the dots stand still.

    <ChatStatus label="Thinking" />
    <ChatStatus label="Ana is typing" icon={null} />
-->
<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import type { IconName } from '../icons'

	let {
		label = 'Thinking',
		icon = 'lucide:sparkles' as IconName,
		class: cls = '',
	}: {
		/** What's going on ("Thinking", "Ana is typing"), read once by a screen reader. Default: 'Thinking'. */
		label?: string
		/** Sparkles means AI (rule 11); `null` for a person typing. */
		icon?: IconName | null
		/** Classes added to the line. */
		class?: string
	} = $props()
</script>

<div
	class="chat-status {cls}"
	role="status"
	data-chat-status="">
	{#if icon}<ParasolIcon
			name={icon}
			class="size-3.5" />{/if}{label}<span
		class="chat-dots"
		aria-hidden="true"><i></i><i></i><i></i></span>
</div>

<style>
	.chat-status {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 2px 0 6px;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
	.chat-dots {
		display: inline-flex;
		gap: 3px;
	}
	.chat-dots i {
		display: block;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: currentColor;
		animation: chat-dot 1.2s ease-in-out infinite;
	}
	.chat-dots i:nth-child(2) {
		animation-delay: 0.15s;
	}
	.chat-dots i:nth-child(3) {
		animation-delay: 0.3s;
	}
	@keyframes chat-dot {
		0%,
		60%,
		100% {
			opacity: 0.3;
		}
		30% {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chat-dots i {
			animation: none;
			opacity: 0.6;
		}
	}
	:global([data-parasol-motion='reduced']) .chat-dots i {
		animation: none;
		opacity: 0.6;
	}
</style>
