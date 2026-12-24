<!--
  A one-line notice across the top of a pane (offline, a partial result, a sync problem). An icon,
  the words, an optional action at the end. It says what is true and what still works ("Offline.
  Showing what's loaded"), never only that something went wrong. role="status", so it is read out
  when it appears. Which one to use: a state that lasts while the pane shows → Notice; a moment
  ("Saved") → a toast (@parasolui/ui/toast); nothing to show at all → EmptyState (@parasolui/ui/desktop).

    {#if !connection.online}
      <Notice tone="warn" icon="lucide:wifi-off">Offline. Showing what's loaded.</Notice>
    {/if}

  `connection` is @parasolui/ui/sync.
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import type { IconName } from '../../icons'
	import type { Snippet } from 'svelte'
	import { barEdges } from '../../bar-edges'

	let {
		tone = 'neutral',
		variant = 'box',
		inset,
		icon,
		children,
		action,
	}: {
		/** The notice's color: `neutral`, `info`, `warn` or `error`. Default: 'neutral'. */
		tone?: 'neutral' | 'info' | 'warn' | 'error'
		/** `box`: a rounded box set in from the pane's sides. `bar`: a strip across the pane's full width, with a rule under it (a warning over a thread, as Gmail's). */
		variant?: 'box' | 'bar'
		/** A bar's room before its icon (a CSS length), so its text can line up with the pane's content. Unless given: the bar gutter (`--parasol-bar-gutter`, in a DesktopShell page), else the page pad. */
		inset?: string
		/** An icon before the words. */
		icon?: IconName
		/** The words: what is true and what still works. */
		children: Snippet
		/** A kit Button at size xs (Retry), or a few. In a narrow pane several go on a line of their own, under the words. */
		action?: Snippet
	} = $props()
</script>

<div class="parasol-notice" data-tone={tone} data-variant={variant} style:--parasol-notice-inset={inset} role="status" {@attach variant === 'bar' ? barEdges() : undefined}>
	{#if icon}<ParasolIcon name={icon} class="parasol-notice-icon size-3.5" />{/if}
	<span class="parasol-notice-text">{@render children()}</span>
	{#if action}<span class="parasol-notice-action">{@render action()}</span>{/if}
</div>

<style>
	.parasol-notice {
		--tone: var(--muted-foreground);
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex: none;
		min-height: var(--parasol-control-h-md);
		margin: 0 calc(var(--parasol-inset) / 2);
		padding: 0.25rem 0.375rem 0.25rem 0.625rem;
		border-radius: var(--parasol-radius-6);
		background: color-mix(in oklab, var(--tone) 10%, var(--background));
		color: var(--tone);
		font-size: var(--parasol-type-caption);
	}
	/* Its start is `inset` if given, else the bar gutter where one is set (a DesktopShell page), so
	   its icon lines up with the page's other bars, else the page pad; its end is the bar gutter
	   too, less what the action's padding hangs out (barEdges). */
	.parasol-notice[data-variant='bar'] {
		margin: 0;
		border-radius: 0;
		padding-inline-start: var(--parasol-notice-inset, calc(var(--parasol-bar-gutter, var(--parasol-page-pad)) - var(--parasol-bar-hang-start, 0px)));
		padding-inline-end: calc(var(--parasol-bar-gutter, 0.375rem) - var(--parasol-bar-hang-end, 0px));
		border-block-end: 1px solid color-mix(in oklab, var(--tone) 20%, var(--background));
	}
	.parasol-notice[data-tone='neutral'] {
		background: var(--muted);
	}
	.parasol-notice[data-tone='info'] {
		--tone: var(--info-text);
	}
	.parasol-notice[data-tone='warn'] {
		--tone: var(--warning-text);
	}
	.parasol-notice[data-tone='error'] {
		--tone: var(--destructive-text);
	}
	.parasol-notice-text {
		flex: 1;
		min-width: 0;
	}
	.parasol-notice-action {
		flex: none;
		margin-inline-start: auto;
	}
	/* Several buttons leave the words no room beside them in a narrow pane (a phone): they go under them. */
	.parasol-notice:has(:global(button ~ button)) {
		container: parasol-notice / inline-size;
		flex-wrap: wrap;
	}
	@container parasol-notice (width < 28rem) {
		.parasol-notice-action {
			flex: 1 0 100%;
		}
		/* From where the words start: past the icon and the gap. */
		.parasol-notice:has(> :global(.parasol-notice-icon)) .parasol-notice-action {
			padding-inline-start: 1.375rem;
		}
	}
</style>
