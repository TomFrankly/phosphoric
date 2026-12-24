<!--
  One section of a detail pane's body, with the same heading and spacing as DetailFields'
  `title`, so every section of a pane keeps one rhythm (rule 36): the section gap above, a
  caption-size heading, the gap under it. Use it for anything that isn't label / value pairs (a
  MeterList, a row of thumbnails, a paragraph); for label / value pairs, DetailFields.

  `actions` sit at the end of the heading's line, for a small button or link about the section
  (an "Open in Circle", an Edit): keep them small (`size="xs"`), the heading stays the caption.

    <DetailSection title="Storage"><MeterList … /></DetailSection>
    <DetailSection title="Order">
      {#snippet actions()}<Button variant="ghost" size="xs">Open</Button>{/snippet}
      …
    </DetailSection>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'

	let {
		title,
		children,
		actions,
	}: {
		/** The section's heading. */
		title: string
		/** The section's content, under the heading. */
		children: Snippet
		/** A small button or link at the end of the heading. */
		actions?: Snippet
	} = $props()
	const id = `parasol-section-${Math.random().toString(36).slice(2, 8)}`
</script>

<section class="parasol-detail-section" aria-labelledby={id}>
	{#if actions}
		<div class="parasol-detail-section-head">
			<h3 class="parasol-detail-section-title" {id}>{title}</h3>
			<div class="parasol-detail-section-actions">{@render actions()}</div>
		</div>
	{:else}
		<h3 class="parasol-detail-section-title" {id}>{title}</h3>
	{/if}
	{@render children()}
</section>

<style>
	.parasol-detail-section {
		margin-top: var(--parasol-section-gap);
	}
	.parasol-detail-section-title {
		margin: 0 0 0.5rem;
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		color: var(--subtle-foreground);
	}
	/* With actions the heading's line is a row: the title, then the actions at its end. The row
	   takes the title's gap under it, and a small control reaches into the space above and below
	   it, so the heading's line is no taller than without one. */
	.parasol-detail-section-head {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		min-width: 0;
		margin-bottom: 0.5rem;
	}
	.parasol-detail-section-head .parasol-detail-section-title {
		flex: 1;
		min-width: 0;
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-detail-section-actions {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-0-5);
		margin-block: calc(-1 * var(--parasol-space-1));
	}
</style>
