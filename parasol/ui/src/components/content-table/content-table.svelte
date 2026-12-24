<!--
  A table in reading content (an answer, an article, a note): a rounded edge, a tinted header row, striped rows that tint under the pointer, cells
  that wrap at word boundaries, and a wide table scrolling sideways inside its edge. Under its
  end corner hangs a Copy as Markdown tab (tableToMarkdown). The tab's label is drawn by CSS, so
  selecting across the table never picks it up. Pass a plain <table>; without a <thead> the first
  row is styled as the header when it is all <th>. Search words: table, grid, rows, markdown,
  copy table, data table in prose.

    <ContentTable>
      <table><thead><tr><th>Rune</th><th>Purpose</th></tr></thead><tbody>…</tbody></table>
    </ContentTable>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import { kitHost } from '../../host'
	import { tableToMarkdown } from './table-markdown'

	let {
		copy = true,
		class: cls = '',
		children,
	}: {
		/** Show the Copy as Markdown tab. */
		copy?: boolean
		/** Classes added to the table's edge (the wrapper). */
		class?: string
		/** The plain `<table>` to style. */
		children: Snippet
	} = $props()

	let scroll = $state<HTMLElement | null>(null)
	let phase = $state<'idle' | 'copied' | 'failed'>('idle')
	let timer: ReturnType<typeof setTimeout> | undefined
	$effect(() => () => clearTimeout(timer))

	// No <thead>: a first row of all <th> is the header (stripes start a row later).
	$effect(() => {
		const table = scroll?.querySelector('table')
		if (!table || table.tHead) return
		const first = table.rows[0]
		const headed = !!first && Array.from(first.cells).every((cell) => cell.tagName === 'TH')
		table.toggleAttribute('data-head-row', headed)
	})

	async function copyTable(event: MouseEvent) {
		const table = scroll?.querySelector('table')
		if (!table) return
		let ok = true
		try {
			await navigator.clipboard.writeText(tableToMarkdown(table))
		} catch {
			ok = false
		}
		if (ok) kitHost().confirmTooltip?.(event.currentTarget as HTMLElement, 'Copied')
		phase = ok ? 'copied' : 'failed'
		clearTimeout(timer)
		timer = setTimeout(() => (phase = 'idle'), 2000)
	}
</script>

<div
	class="parasol-content-table {cls}"
	data-content-table="">
	<div
		class="parasol-content-table-scroll"
		bind:this={scroll}>
		{@render children()}
	</div>
	{#if copy}
		<div class="parasol-content-table-tools">
			<Button
				variant="ghost"
				size="sm"
				class="parasol-content-table-copy"
				aria-label="Copy table as Markdown"
				data-table-chrome=""
				data-copied={phase === 'copied' || undefined}
				data-label={phase === 'copied' ? 'Copied' : phase === 'failed' ? "Couldn't copy" : 'Copy as Markdown'}
				onmousedown={(event: MouseEvent) => event.preventDefault()}
				onclick={copyTable}>
				<ParasolIcon name={phase === 'copied' ? 'lucide:check' : 'lucide:copy'} />
			</Button>
		</div>
	{/if}
</div>

<style>
	.parasol-content-table {
		display: flow-root;
	}
	/* The edge: its end-bottom corner square when the Copy tab hangs from it. */
	.parasol-content-table-scroll {
		overflow-x: auto;
		overscroll-behavior-x: none;
		border: 1px solid var(--parasol-editor-table-edge);
		border-radius: var(--radius-lg); /* the same corner as CodeBlock */
	}
	.parasol-content-table:has(.parasol-content-table-tools) .parasol-content-table-scroll {
		border-end-end-radius: 0;
	}
	.parasol-content-table :global(table) {
		width: 100%;
		min-width: 18rem;
		margin: 0;
		border-collapse: separate;
		border-spacing: 0;
		font-size: var(--parasol-type-label);
		line-height: 1.5;
	}
	.parasol-content-table :global(:is(th, td)) {
		padding: 0.6em 0.9em;
		border: 0;
		border-inline-end: 1px solid var(--parasol-editor-table-edge);
		border-bottom: 1px solid var(--border);
		text-align: start;
		vertical-align: top;
		word-break: keep-all;
		overflow-wrap: normal;
		text-wrap: pretty;
	}
	.parasol-content-table :global(tr > :last-child) {
		border-inline-end: 0;
	}
	.parasol-content-table :global(tr:last-child > *) {
		border-bottom: 0;
	}
	.parasol-content-table :global(thead tr:last-child > *) {
		border-bottom: 1px solid var(--border);
	}
	.parasol-content-table :global(th) {
		background: var(--parasol-editor-table-head-reader);
		color: var(--foreground);
		font-weight: 600;
	}
	.parasol-content-table :global(td) {
		background: var(--background);
		transition: background-color var(--parasol-duration-base) ease;
	}
	.parasol-content-table :global(tbody tr:nth-child(even) > td),
	.parasol-content-table :global(table[data-head-row] tbody tr:nth-child(odd) > td) {
		background: var(--parasol-editor-table-stripe);
	}
	.parasol-content-table :global(table[data-head-row] tbody tr:nth-child(even) > td) {
		background: var(--background);
	}
	@media (hover: hover) {
		.parasol-content-table :global(tbody tr:hover > td) {
			background: color-mix(in srgb, var(--foreground) 5%, var(--background));
		}
	}
	.parasol-content-table :global(:is(th, td) > :last-child) {
		margin-bottom: 0;
	}
	/* Copy as Markdown: a tab hanging from the edge's end corner. Its label is CSS (data-label),
	   so it adds no text to a selection or a copy of the page. */
	.parasol-content-table-tools {
		display: flex;
		justify-content: flex-end;
		user-select: none;
	}
	.parasol-content-table-tools :global(.parasol-content-table-copy) {
		height: auto;
		gap: 0.4rem;
		padding: 0.4rem 0.75rem;
		border: 1px solid var(--parasol-editor-table-edge);
		border-top: 0;
		border-radius: 0 0 var(--radius-md) var(--radius-md);
		background: var(--background);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		line-height: 1;
	}
	@media (hover: hover) {
		.parasol-content-table-tools :global(.parasol-content-table-copy:hover) {
			background: var(--color-parasol-bg-1);
			color: var(--foreground);
		}
	}
	.parasol-content-table-tools :global(.parasol-content-table-copy[data-copied]) {
		color: var(--primary-text, var(--foreground));
	}
	.parasol-content-table-tools :global(.parasol-content-table-copy::after) {
		content: attr(data-label);
	}
</style>
