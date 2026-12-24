<!--
  A dense table for a desktop window: a sticky header, rows at --parasol-row-h, one selected
  row (a tint, design rule 6), sorting from the headers, skeleton rows while loading and an
  `empty` snippet when there's nothing. A column without a width is as wide as its widest cell, up
  to --parasol-table-column-max (24em), and a column of numbers (align: 'end') keeps its header's
  text on its digits' right edge, the sort arrow before it. It is an ARIA grid: Tab focuses it, ↑ ↓ Home End move the
  selection, ↵ opens the row (`onopen`). Rules in dataTable.ts.

  A table longer than 120 rows draws only the rows near the screen, from its first draw
  (@parasolui/ui/list, rule 86), with a spacer above and below: every row is --parasol-row-h
  tall, measured once. The grid keeps aria-rowcount and each row its aria-rowindex, so a screen
  reader still hears where it is.

  `density` sets the row height by name (Compact 34px, Normal 40px, Roomy 48px: `ROW_HEIGHTS`, the
  same heights as a data view's Row height), so a short table in a card matches the views beside
  it. Without it rows are --parasol-row-h tall.

  A column's `tip` says what it means: hovering its header or focusing it (Tab from the grid)
  shows it as a tooltip, and the header is described by it. That is the way to explain a column.
  `header` is for a real control in the header, after the label in every column and outside the
  sort button; in a number column it ends on the digits' edge in place of the label.

    const columns = [{ key: 'open', label: 'Opens', align: 'end', tip: 'Emails opened at least once.' }, …]
    <DataTable {columns} {rows} key={(r) => r.id} density="roomy">
      {#snippet header(column)}{#if column.key === 'sent'}<Button size="icon-xs" variant="ghost" aria-label="Filter sent">…</Button>{/if}{/snippet}
    </DataTable>
  `rows` is the whole list, held in memory (sorting copies it). Rows from a source that filters,
  searches, groups or pages from a server (`PagedSource`) go in a ViewHost (@parasolui/views).

    <DataTable {columns} {rows} key={(r) => r.id} bind:selected bind:sort onopen={show}>
      {#snippet cell(row, column)}…{/snippet}
    </DataTable>
-->
<script lang="ts" generics="T">
	import { revealOffset, windowOf } from '../virtual'
	import type { Snippet } from 'svelte'
	import ParasolIcon from '../icon.svelte'
	import { pointerIntent } from '../pointer-intent'
	import Skeleton from './Skeleton.svelte'
	import { shellTooltip } from './shellTooltip.svelte'
	import { gridTracks, moveSelection, nextSort, rowHeightPx, sortRows, type TableColumn, type TableDensity, type TableSort } from './dataTable'

	let {
		columns,
		rows,
		key,
		cell,
		selected = $bindable(null),
		sort = $bindable(null),
		loading = false,
		loadingRows = 8,
		empty,
		label = 'Table',
		onopen,
		rowProps,
		density,
		header,
	}: {
		/** The columns, in order: each one's key, header and sorting. */
		columns: TableColumn<T>[]
		/** Every row, held in memory; sorting works on a copy. */
		rows: T[]
		/** A row's unique id, used for `selected` and to keep rows apart. */
		key: (row: T) => string
		/** A cell's content. Without it the cell shows `row[column.key]`. */
		cell?: Snippet<[T, TableColumn<T>]>
		/** The selected row's key, or null. Bindable. */
		selected?: string | null
		/** The column and direction rows are sorted by, or null for the order given. Bindable. */
		sort?: TableSort
		/** Shows skeleton rows in place of the rows. */
		loading?: boolean
		/** How many skeleton rows show while loading. */
		loadingRows?: number
		/** Shown in place of the rows when there are none. */
		empty?: Snippet
		/** The grid's accessible name. Default: 'Table'. */
		label?: string
		/** ↵ or a double-click on a row. */
		onopen?: (row: T) => void
		/** More attributes for a row (`data-*`, `draggable` and its handlers, `oncontextmenu`); the table's own role, selection and click win. */
		rowProps?: (row: T) => Record<string, unknown>
		/** The row height by name: 'compact' (34px), 'normal' (40px) or 'roomy' (48px), as a data view's Row height. Default: --parasol-row-h. */
		density?: TableDensity
		/** A control in a column's header, after its label and outside the sort button (a menu or filter button). To explain a column, give it a `tip` instead. */
		header?: Snippet<[TableColumn<T>]>
	} = $props()

	const id = `parasol-table-${Math.random().toString(36).slice(2, 8)}`
	const rowId = (k: string) => `${id}-${k.replace(/[^\w-]/g, '_')}`
	const tipId = (c: TableColumn<T>) => `${id}-tip-${c.key.replace(/[^\w-]/g, '_')}`
	const shown = $derived(sortRows(rows, columns, sort))
	const keys = $derived(shown.map(key))
	const tracks = $derived(gridTracks(columns))

	let body = $state<HTMLElement | null>(null)
	/** One row's height (--parasol-row-h, layout px); the sticky header is one row tall too. */
	let probe = $state(0)
	let viewport = $state(0)
	let scrollTop = $state(0)

	// The rows in view sit below the sticky header, so the window and the reveal work in the
	// space under it.
	const below = $derived(Math.max(0, viewport - probe))
	const win = $derived(windowOf(scrollTop, below, probe, shown.length))
	const drawn = $derived(shown.slice(win.start, win.end))
	const drawnKeys = $derived(keys.slice(win.start, win.end))

	function select(k: string) {
		selected = k
		const i = keys.indexOf(k)
		if (!body || !probe || i < 0) return
		const top = revealOffset(i, { scrollTop: body.scrollTop, viewport: below, rowHeight: probe, count: keys.length })
		// The state too, so a row past the window is drawn in the same update.
		if (top !== null) body.scrollTop = scrollTop = top
	}

	function keydown(event: KeyboardEvent) {
		// A header's own controls (a sort button, a label with a tip, what `header` adds) keep their keys.
		if (event.target instanceof Element && event.target.closest('.parasol-table-head')) return
		if (event.key === 'Enter' && selected !== null) {
			const row = shown[keys.indexOf(selected)]
			if (row !== undefined) {
				event.preventDefault()
				onopen?.(row)
			}
			return
		}
		const next = moveSelection(keys, selected, event.key)
		if (next === undefined) return
		event.preventDefault()
		select(next)
	}

	const ariaSort = (c: TableColumn<T>) => (sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : c.compare ? 'none' : undefined)
	const plain = (row: T, c: TableColumn<T>) => String((row as Record<string, unknown>)[c.key] ?? '')
</script>

<div
	class="parasol-table"
	role="grid"
	aria-label={label}
	aria-rowcount={loading ? -1 : shown.length + 1}
	aria-busy={loading || undefined}
	aria-activedescendant={selected !== null && drawnKeys.includes(selected) ? rowId(selected) : undefined}
	tabindex="0"
	onkeydown={keydown}
	onscroll={() => (scrollTop = body!.scrollTop)}
	bind:clientHeight={viewport}
	{@attach pointerIntent()}
	style:--parasol-table-tracks={tracks}
	style:--parasol-row-h={density ? `${rowHeightPx(density)}px` : undefined}
	data-density={density}
	bind:this={body}
>
	<div class="parasol-table-probe" aria-hidden="true" bind:clientHeight={probe}></div>
	<div class="parasol-table-head" role="row" aria-rowindex={1}>
		{#each columns as c (c.key)}
			{@const described = c.tip ? tipId(c) : undefined}
			<div class="parasol-table-th" role="columnheader" aria-sort={ariaSort(c)} aria-describedby={described} data-align={c.align}>
				<!-- A header with a tip is a tab stop, so the keyboard can show it too; the others keep the grid one stop. -->
				{#if c.compare}
					<button
						type="button"
						class="parasol-table-sort"
						tabindex={c.tip ? 0 : -1}
						aria-describedby={described}
						onclick={() => (sort = nextSort(sort, c.key))}
						{@attach shellTooltip(c.tip)}
					>
						<span class:sr-only={c.hideLabel}>{c.label}</span>
						<ParasolIcon
							name={sort?.key === c.key ? (sort.dir === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down') : 'lucide:arrow-up-down'}
							class="parasol-table-sort-icon size-3"
							data-on={sort?.key === c.key ? '' : undefined}
						/>
					</button>
				{:else if c.tip}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex (a Tab stop so a keyboard reaches the column's tip, as the sort button is for a sortable column) -->
					<span class="parasol-table-label" class:sr-only={c.hideLabel} tabindex="0" aria-describedby={described} {@attach shellTooltip(c.tip)}>{c.label}</span>
				{:else}
					<span class:sr-only={c.hideLabel}>{c.label}</span>
				{/if}
				{#if c.tip}<span id={described} hidden>{c.tip}</span>{/if}
				{#if header}<span class="parasol-table-th-more">{@render header(c)}</span>{/if}
			</div>
		{/each}
	</div>
	{#if loading}
		{#each { length: loadingRows }, i (i)}
			<div class="parasol-table-row" role="row" aria-hidden="true">
				{#each columns as c, j (c.key)}
					<div class="parasol-table-td" data-align={c.align}>
						<Skeleton width={j === 0 ? `${55 + ((i * 17) % 35)}%` : `${40 + ((i * 13 + j * 7) % 40)}%`} />
					</div>
				{/each}
			</div>
		{/each}
	{:else if shown.length === 0}
		<div class="parasol-table-empty" role="row"><div role="gridcell">{@render empty?.()}</div></div>
	{:else}
		{#if win.start > 0}<div class="parasol-table-pad" aria-hidden="true" style:height="{win.start * probe}px"></div>{/if}
		{#each drawn as row, j (drawnKeys[j])}
			{@const k = drawnKeys[j]}
			<!-- Read once per row: with rowProps spread, every attribute below is set by one effect, which
			     would otherwise run again on every row for each arrow key, not just the two that change. -->
			{@const on = selected === k}
			<!-- The grid takes the keys (keydown above); a click only picks the row. -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
			<div
				{...rowProps?.(row)}
				class="parasol-table-row"
				role="row"
				id={rowId(k)}
				aria-rowindex={win.start + j + 2}
				aria-selected={on}
				data-selected={on || undefined}
				onclick={() => (selected = k)}
				ondblclick={() => onopen?.(row)}
			>
				{#each columns as c (c.key)}
					<div class="parasol-table-td" role="gridcell" data-align={c.align}>
						{#if cell}{@render cell(row, c)}{:else}<span class="parasol-table-text">{plain(row, c)}</span>{/if}
					</div>
				{/each}
			</div>
		{/each}
		{#if win.end < shown.length}<div class="parasol-table-pad" aria-hidden="true" style:height="{(shown.length - win.end) * probe}px"></div>{/if}
	{/if}
</div>

<style>
	.parasol-table {
		--parasol-table-cell-x: calc(var(--parasol-inset) / 2);
		display: grid;
		grid-template-columns: var(--parasol-table-tracks);
		align-content: start;
		flex: 1;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: none;
		font-size: var(--parasol-type-body);
		font-variant-numeric: tabular-nums;
		outline: none; /* focus-ok: the selected row draws the ring while the grid has focus-visible (below) */
	}
	/* Measures --parasol-row-h once; out of flow, so it takes no grid cell. */
	.parasol-table-probe {
		position: absolute;
		visibility: hidden;
		pointer-events: none;
		width: 0;
		height: var(--parasol-row-h);
	}
	.parasol-table-pad {
		grid-column: 1 / -1;
	}
	.parasol-table-head,
	.parasol-table-row,
	.parasol-table-empty {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
	}
	.parasol-table-head {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--parasol-sticky-fill, var(--background));
		box-shadow: inset 0 -1px 0 var(--border-subtle);
	}
	.parasol-table-th {
		display: flex;
		align-items: center;
		min-width: 0;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-table-cell-x);
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		color: var(--muted-foreground);
		white-space: nowrap;
	}
	.parasol-table-th-more {
		display: inline-flex;
		align-items: center;
		margin-inline-start: var(--parasol-space-1);
		&:empty {
			display: none;
		}
	}
	/* In a number column what `header` adds ends on the digits' edge, as the label does without it.
	   An icon button lines up by its glyph, its hover box reaching past it as the sort button's does:
	   the box is invisible until hovered, and a glyph inset by the box's padding reads as out of line. */
	[data-align='end'] .parasol-table-th-more:has(> :global([data-slot='button'][data-size='icon-xs']:last-child)) {
		margin-inline-end: calc(var(--spacing) * -1.25);
	}
	[data-align='end'] .parasol-table-th-more:has(> :global([data-slot='button'][data-size='icon-sm']:last-child)) {
		margin-inline-end: calc(var(--spacing) * -1.5);
	}
	.parasol-table-th:first-child,
	.parasol-table-td:first-child {
		padding-inline-start: var(--parasol-gutter);
	}
	.parasol-table-th:last-child,
	.parasol-table-td:last-child {
		padding-inline-end: var(--parasol-gutter);
	}
	[data-align='end'] {
		justify-content: flex-end;
		text-align: end;
	}
	/* The arrow goes before the label, so the label ends where the column's numbers end. */
	[data-align='end'] .parasol-table-sort {
		flex-direction: row-reverse;
	}
	.parasol-table-sort {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		margin: 0 -0.25rem;
		padding: 0.125rem 0.25rem;
		border-radius: var(--parasol-radius-4);
		color: inherit;
		font: inherit;
		background: transparent;
		cursor: pointer;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	.parasol-table-label {
		margin: 0 -0.25rem;
		padding: 0.125rem 0.25rem;
		border-radius: var(--parasol-radius-4);
	}
	.parasol-table-sort:focus-visible,
	.parasol-table-label:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: 0;
	}
	.parasol-table-sort :global(.parasol-table-sort-icon) {
		opacity: 0;
	}
	.parasol-table-sort:hover :global(.parasol-table-sort-icon),
	.parasol-table-sort:focus-visible :global(.parasol-table-sort-icon),
	.parasol-table-sort :global(.parasol-table-sort-icon[data-on]) {
		opacity: 1;
	}
	.parasol-table-row {
		cursor: default;
		@media (hover: hover) {
			&:hover:not([data-selected]):not(:global([data-pointer-idle]) *) {
				background: var(--parasol-tint-hover);
			}
		}
		&[data-selected] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	/* The grid is one tab stop (arrows move the selection), so the selected row takes the ring,
	   inside because the scroller clips. With no row selected, the grid draws it. */
	.parasol-table:focus-visible:not(:has(.parasol-table-row[data-selected])) {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-table:focus-visible .parasol-table-row[data-selected] {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-table-td {
		display: flex;
		align-items: center;
		min-width: 0;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-table-cell-x);
		color: var(--foreground);
	}
	.parasol-table-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-table-empty > div {
		grid-column: 1 / -1;
		display: flex;
	}
</style>
