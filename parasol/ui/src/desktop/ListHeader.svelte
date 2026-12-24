<!--
  The header of a list column. It sits over the list column only, not across the detail beside
  it: what it says (the view's name, its count) is about the list, and a full-width bar would take
  height from the detail for nothing (rule 38). It is one line, the same height as DetailPanel's
  bar, so the two panes' lines meet.

  It starts and ends on the list's box edge (rule 37): the rows' highlight edge (`--parasol-list-edge`,
  `--parasol-list-edge-end`), where the search field's box starts and ends too. The title and the
  controls at its end line up with the boxes below them, not with the text inside them. A filter
  row under it is ListToolbar, on the same edges.

  `onmenu` shows the sidebar button (a phone, where the sidebar is a drawer); no hand-rolled one.

    <ListHeader title="Inbox" count="1,204" onmenu={viewport.phone ? () => (drawer = true) : undefined} />
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import MenuButton from './MenuButton.svelte'
	import SidebarToggle from './SidebarToggle.svelte'

	let {
		title,
		count,
		leading,
		actions,
		onmenu,
		sidebarToggle = false,
	}: {
		/** The list's name: the view, the folder ("Inbox"). */
		title: string
		/** Quiet text at the end: how many rows, "3 of 40" while searching. */
		count?: string
		/** Before the title: the sidebar button on a phone. */
		leading?: Snippet
		/** Small buttons at the header's end, after the count. */
		actions?: Snippet
		/** Shows the sidebar button before the title; the page opens its drawer. */
		onmenu?: () => void
		/** Shows a hidden Sidebar's button first (SidebarToggle): this is the main area's top header. */
		sidebarToggle?: boolean
	} = $props()
</script>

<header class="parasol-list-header">
	{#if sidebarToggle}<SidebarToggle />{/if}
	{#if onmenu}<div class="parasol-list-header-lead"><MenuButton onclick={onmenu} /></div>{/if}
	{#if leading}<div class="parasol-list-header-lead">{@render leading()}</div>{/if}
	<h1 class="parasol-list-header-title">{title}</h1>
	{#if count}<span class="parasol-list-header-count" aria-live="off">{count}</span>{/if}
	{#if actions}<div class="parasol-list-header-actions">{@render actions()}</div>{/if}
</header>

<style>
	.parasol-list-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex: none;
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		/* Its start lines up with the rows' text below it: the list's edge plus a row's own inset (ListPane). */
		padding-inline: calc(var(--parasol-list-edge, var(--parasol-inset)) + 0.5rem) var(--parasol-list-edge-end, var(--parasol-inset));
		box-shadow: inset 0 -1px 0 var(--border-subtle);
	}
	/* A leading button's box starts on the box edge, like the search field's. */
	.parasol-list-header-lead {
		display: flex;
		flex: none;
	}
	/* The count sits right after the title (as Mail's and Notion's do), not out at the end where it
	   reads as one of the header's buttons; the buttons take the end. */
	.parasol-list-header-title {
		flex: 0 1 auto;
		min-width: 0;
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-title);
		font-weight: 600;
		line-height: 1.3;
		color: var(--foreground-strong);
	}
	.parasol-list-header-count {
		flex: none;
		font-size: var(--parasol-type-caption);
		font-variant-numeric: tabular-nums;
		color: var(--subtle-foreground);
	}
	/* Even to the eye: a ghost icon button's own padding is the room round its icon, so two sit
	   flush (icon to icon is that padding twice); a filled button (New) keeps the gap, which with
	   the ghost's padding beside it comes to the same distance. */
	.parasol-list-header-actions {
		margin-inline-start: auto;
		display: flex;
		align-items: center;
		gap: 0.375rem;
		flex: none;
	}
	.parasol-list-header-actions:has(:global(> [data-variant='ghost'] + [data-variant='ghost'])) {
		gap: 0;
	}
	.parasol-list-header-actions > :global(:not([data-variant='ghost']):not(:first-child)) {
		margin-inline-start: 0.375rem;
	}
</style>
