<!--
  What a pane shows when it has nothing to show: an icon on a muted tile, a title, a line
  of help and an optional action. Centred in a pane; left-aligned, from the top, in a list or a
  drawer (a ListPane's `empty` slot does it on its own; `align="start"` anywhere else), where a
  centred block floats away from the rows it stands in for.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import ParasolIcon from '../icon.svelte'
	import type { IconName } from '../icons'

	let {
		icon,
		title,
		description,
		children,
		actions,
		align = 'center',
	}: {
		/** The icon on the muted tile. */
		icon?: IconName
		/** What's missing, in a few words ("No messages"). */
		title: string
		/** A line of help under the title. */
		description?: string
		/** The help line with markup in it (a key, a link), in place of `description`. */
		children?: Snippet
		/** A button or two under the help line ("New message"). */
		actions?: Snippet
		/** `center` in a pane; `start` in a list or a drawer (ListPane sets it). */
		align?: 'center' | 'start'
	} = $props()
</script>

<div class="parasol-empty" role="status" data-align={align === 'start' ? 'start' : undefined}>
	{#if icon}
		<span class="parasol-empty-icon"><ParasolIcon name={icon} class="size-5" /></span>
	{/if}
	<div class="parasol-empty-title">{title}</div>
	{#if children}<p class="parasol-empty-text">{@render children()}</p>{:else if description}<p class="parasol-empty-text">{description}</p>{/if}
	{#if actions}<div class="parasol-empty-actions">{@render actions()}</div>{/if}
</div>

<style>
	.parasol-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		flex: 1;
		gap: 0.375rem;
		padding: var(--parasol-page-pad);
		text-align: center;
	}
	.parasol-empty[data-align='start'],
	:global(.parasol-list-empty) .parasol-empty,
	:global(.parasol-sidebar-drawer) .parasol-empty {
		align-items: flex-start;
		justify-content: flex-start;
		text-align: start;
	}
	.parasol-empty-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		margin-bottom: 0.375rem;
		border-radius: var(--parasol-radius-8);
		background: var(--muted);
		color: var(--muted-foreground);
	}
	.parasol-empty-title {
		font-size: var(--parasol-type-title);
		font-weight: 600;
		color: var(--foreground-strong);
	}
	.parasol-empty-text {
		margin: 0;
		max-width: 22rem;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
	.parasol-empty-actions {
		display: flex;
		gap: var(--parasol-gap);
		margin-top: 0.5rem;
	}
</style>
