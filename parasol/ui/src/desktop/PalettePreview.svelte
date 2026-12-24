<!--
  The command palette's preview pane (CommandPalette.svelte draws it beside a page's list): the
  highlighted row's picture, where it lives, its icon and name, a line or two about it, its facts and
  a longer text (a page's opening lines). `more` is what the preview's `load` gave: it adds to the
  text, facts and body, and the parts keep their order, so what comes later fills in after what is
  there. With `query`, the words typed are bold in the text and body (a search page's snippet).
  Hidden while the palette's body is narrower than 40rem (a container query), so the list keeps its
  room rather than squeezing.
-->
<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import { markRuns } from '../palette-search'
	import { wordRanges } from './palette-preview.svelte'
	import type { Preview, PreviewMore } from '../actions'

	let { preview, more, picture = null, query = '' }: { preview: Preview | undefined; more?: PreviewMore | null; picture?: string | null; query?: string } = $props()

	const text = $derived(more?.text ?? preview?.text)
	const facts = $derived([...(preview?.facts ?? []), ...(more?.facts ?? [])])
	/** The body's paragraphs: one per line, empty lines dropped. */
	const body = $derived(
		(more?.body ?? preview?.body ?? '')
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean),
	)
</script>

{#snippet marked(s: string)}{#each markRuns(s, query ? wordRanges(s, query) : undefined) as run, i (i)}{#if run.hit}<b class="parasol-palette-mark">{run.text}</b>{:else}{run.text}{/if}{/each}{/snippet}

<aside class="parasol-palette-preview" aria-live="polite" aria-label="Preview" data-testid="palette-preview">
	{#if preview}
		{#if preview.image}<div class="parasol-palette-picture" data-drawn={picture ? '' : undefined}>{#if picture}<img src={picture} alt="" />{/if}</div>{/if}
		{#if preview.where}<p class="parasol-palette-where" data-part="where">{preview.where}</p>{/if}
		<h3>
			{#if preview.icon}<ParasolIcon name={preview.icon} class="parasol-palette-preview-icon" />{/if}
			<span>{preview.title}</span>
		</h3>
		{#if text}<p data-part="text">{@render marked(text)}</p>{/if}
		{#if facts.length}
			<dl>
				{#each facts as [name, value], i (`${i}:${name}`)}<dt>{name}</dt><dd>{value}</dd>{/each}
			</dl>
		{/if}
		{#if body.length}
			<div class="parasol-palette-preview-body" data-part="body">
				{#each body as line, i (i)}<p>{@render marked(line)}</p>{/each}
			</div>
		{/if}
	{/if}
</aside>

<style>
	/* The preview, beside the list on a page whose items have one. */
	.parasol-palette-preview {
		display: flex;
		flex-direction: column;
		flex: none;
		width: min(44%, 22.5rem);
		min-height: 0;
		padding: 0.875rem 1rem;
		border-left: 1px solid var(--border-subtle);
		overflow: hidden;
		/* The page's text runs to the pane's foot and fades there, with no band of blank pane
		   between the fade and the footer's divider. */
		&:has(.parasol-palette-preview-body) {
			padding-block-end: 0;
		}
		& h3 {
			display: flex;
			align-items: flex-start;
			gap: 0.5rem;
			margin: 0.75rem 0 0.5rem;
			font-size: var(--parasol-type-title);
			font-weight: 600;
			line-height: 1.35;
			color: var(--foreground-strong);
			overflow-wrap: anywhere;
		}
		& h3:first-child,
		& .parasol-palette-where + h3 {
			margin-top: 0;
		}
		& p {
			margin: 0 0 0.5rem;
			font-size: var(--parasol-type-body);
			color: var(--muted-foreground);
			overflow-wrap: anywhere;
		}
		& dl {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			gap: 0.25rem 0.75rem;
			flex: none;
			margin: 0 0 0.75rem;
			font-size: var(--parasol-type-body);
		}
		& dt {
			color: var(--muted-foreground);
		}
		& dd {
			margin: 0;
			text-align: right;
			font-variant-numeric: tabular-nums;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
	p.parasol-palette-where {
		margin: 0.75rem 0 0.25rem;
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
		&:first-child {
			margin-top: 0;
		}
	}
	.parasol-palette-preview :global(.parasol-palette-preview-icon) {
		flex: none;
		width: 1rem;
		height: 1rem;
		margin-top: 0.2em;
		color: var(--muted-foreground);
	}
	/* The page's opening lines: what doesn't fit fades out at the pane's foot. */
	.parasol-palette-preview-body {
		flex: 1 1 auto;
		min-height: 0;
		overflow: hidden;
		padding-top: 0.625rem;
		border-top: 1px solid var(--border-subtle);
		mask-image: linear-gradient(to bottom, #000 calc(100% - 2.5rem), transparent);
		& p {
			color: var(--foreground);
			line-height: 1.5;
		}
	}
	.parasol-palette-mark {
		font-weight: 600;
		color: var(--foreground-strong);
	}
	/* The whole picture, whatever its shape: definite tracks, so a tall one can't stretch the box and get cut off. */
	.parasol-palette-picture {
		display: grid;
		flex: none;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		aspect-ratio: 4 / 3;
		border-radius: var(--parasol-radius-6);
		background: var(--muted);
		overflow: hidden;
		& img {
			display: block;
			width: 100%;
			height: 100%;
			min-height: 0;
			object-fit: contain;
		}
	}
	/* Narrow: the list keeps its room and the preview goes (the palette's body is the container). */
	@container (width < 40rem) {
		.parasol-palette-preview {
			display: none;
		}
	}
</style>
