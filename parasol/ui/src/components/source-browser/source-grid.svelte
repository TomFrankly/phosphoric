<!--
  A search field over a grid of results in groups, drawing only the rows in view and asking for the
  next page as you near the end: the part of SourceBrowser that shows one source. Tiles are a fixed
  size at least (icons: `size={32}`) or a number of `columns` (pictures: `columns={2} aspect={4 / 3}`);
  either way the tiles fill the row, so the gap after the last column matches the one before the first.

  A combobox: focus stays in the search field, the grid is a listbox and the field names the
  active tile (as Raycast does: few type enough to need the caret). ← → ↑ ↓ move across the grid
  (⌥ or ⌘ with ← → still move in the text, as does a click), Page Up/Down by a page, Home/End once
  the search is empty, ↵ picks, Escape clears the search (an empty one goes on to the host, which closes). The
  pointer takes the highlight only after a real move. `onmenu` opens a tile's menu: a right-click
  (at the pointer), or ⇧F10 / the context-menu key (the active tile); `menu` draws a tile's own ⋯
  button for it. `onlook` is Look closer, which Space runs once the arrows have moved to a tile;
  while `looking`, Space or Escape end it (`onlookend`) and `onactive` follows the arrows, so a
  Look closer pane (`footer`, under the grid) can show each tile in turn.

    <SourceGrid {groups} {version} key={(it) => it.id} name={(it) => it.label} size={32}
      more={b.more} onmore={b.next} onpick={use}>
      {#snippet tile(it)}<Icon value={it.value} />{/snippet}
    </SourceGrid>

  `version` changes for a new list (a new search, another source), not for a page added to it: the
  grid then starts over at the top, on the chosen tile when it's in the list.

  `caption` draws a line under each tile (a credit a source's terms ask to show with each result), or two in a narrow tile, where the caption's parts (its children) stack. It sits outside the tile, since the listbox holds only options: it's hidden from
  screen readers, which hear it as the tile's description instead, and its links are for the
  pointer (the tile's menu has the same credit, for the keyboard).
-->
<script lang="ts" generics="T">
	import { tick, untrack, type Snippet } from 'svelte'
	import ParasolIcon from '../../icon.svelte'
	import { Button } from '../button'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { comboboxProps, optionId, optionProps } from '../../listbox-combobox'
	import { listKey, type GridKey } from '../../list-keys'
	import { openOffset, windowOfTops } from '../../virtual'
	import { pointerIntent } from '../../pointer-intent'
	import { listFade } from '../../list-fade'
	import { isContextMenuKey } from '../context-menu'
	import type { BrowseGroup } from '../../source-browser/model'

	let {
		groups,
		version = 0,
		key,
		name,
		chosen = null,
		onpick,
		tile,
		caption,
		size,
		columns: fixedColumns,
		aspect = 1,
		masonry = false,
		itemAspect,
		gap = 2,
		pad = 8,
		tooltips = true,
		query = $bindable(''),
		placeholder,
		searchLabel,
		label,
		autofocus = true,
		busy = false,
		more = false,
		loadingMore = false,
		error = null,
		moreError = null,
		onretry,
		onmore,
		empty,
		emptyText = 'No results',
		bar,
		menu,
		onmenu,
		onlook,
		looking = false,
		onlookend,
		onactive,
		footer,
		class: className = '',
		'data-testid': testid = 'source-grid',
	}: {
		/** The results, in groups. */
		groups: BrowseGroup<T>[]
		/** Change it for a new list (a new search, another source), not for a page added: the grid starts over at the top, on the chosen tile. */
		version?: number
		/** A result's unique key: matched against `chosen`. */
		key: (item: T) => string
		/** The tile's name: read out, and its tooltip. */
		name: (item: T) => string
		/** The key of the item in use: marked, and where a new list opens. */
		chosen?: string | null
		/** Called with the picked result (a click, or ↵ on the active tile). */
		onpick: (item: T) => void
		/** Draws a result inside its tile. */
		tile: Snippet<[T]>
		/** A line under each tile (a credit), read out as the tile's description. Its children sit in a row, stacked in a narrow tile. */
		caption?: Snippet<[T]>
		/** Tiles at least this wide (px): as many columns as fit, widened to fill the row. */
		size?: number
		/** Or this many columns, filling the width. */
		columns?: number
		/** A tile's width over its height. */
		aspect?: number
		/** Masonry: each tile at its own result's shape (`itemAspect`), in the shortest column; `aspect` for one that doesn't say. */
		masonry?: boolean
		/** A result's width over its height, for masonry. */
		itemAspect?: (item: T) => number | undefined
		/** Space between tiles (px). Default: 2. */
		gap?: number
		/** Space around the grid (px). */
		pad?: number
		/** Name each tile in a tooltip (icons); off when tiles show their own (pictures). */
		tooltips?: boolean
		/** The search field's text. Bindable. */
		query?: string
		/** What the field says it searches: "Search Lucide". */
		placeholder: string
		/** The search field's name for screen readers, when the placeholder doesn't say what it searches. */
		searchLabel?: string
		/** The grid's name ("Page icon"): the listbox's label. */
		label: string
		/** Focuses the search field when it mounts (not on touch screens). Default: true. */
		autofocus?: boolean
		/** The first page is loading: placeholder tiles show in place of results. */
		busy?: boolean
		/** There's another page: the grid asks for it with `onmore` as you near the end. */
		more?: boolean
		/** The next page is loading. */
		loadingMore?: boolean
		/** The message shown, with Try again, when the first page failed. */
		error?: string | null
		/** The message shown at the end of the grid, with Try again, when the next page failed. */
		moreError?: string | null
		/** "Try again", after an error. */
		onretry?: () => void
		/** The grid is near its end and `more` says there's another page. */
		onmore?: () => void
		/** What shows when there are no results and nothing is loading or failed. Default: `emptyText`. */
		empty?: Snippet
		/** The text shown when there are no results. Default: 'No results'. */
		emptyText?: string
		/** Beside the search field, at its height (Color, Remove). */
		bar?: Snippet
		/** A tile's ⋯ menu, top right, shown on hover and on the active tile. Pointer only: pair it with `onmenu`. */
		menu?: Snippet<[T]>
		/** Open a tile's menu: at the pointer (a right-click) or under the tile (the keyboard). */
		onmenu?: (item: T, at: HTMLElement | { x: number; y: number }, keyboard: boolean) => void
		/** Look closer: Space on the active tile (once the arrows have moved to it). Gets the item and its tile. */
		onlook?: (item: T, tile: HTMLElement) => void
		/** A Look closer pane is showing: Space and Escape end it. */
		looking?: boolean
		/** Ends Look closer: Space or Escape while `looking`. */
		onlookend?: () => void
		/** The arrows moved to a tile. */
		onactive?: (item: T) => void
		/** Under the grid (a Look closer pane). */
		footer?: Snippet
		/** Classes added to the root element. */
		class?: string
		/** Test id on the root; its parts get it with a suffix (`-search`, `-tile`). Default: 'source-grid'. */
		'data-testid'?: string
	} = $props()

	const uid = $props.id()
	const listId = `${uid}-grid`
	const HEAD = 28

	const items = $derived(groups.flatMap((g) => g.items))
	let scroller = $state<HTMLElement | null>(null)
	let input = $state<HTMLInputElement | null>(null)
	/** The search has focus: the ring shows on the active tile only then. */
	let inSearch = $state(false)
	let width = $state(0)
	let viewport = $state(0)
	let scrollTop = $state(0)
	const columns = $derived(fixedColumns ?? Math.max(1, Math.floor((width - 2 * pad + gap) / ((size ?? 32) + gap))))
	// The tiles always fill the row, so the space after the last column (to the scroll bar or the
	// edge) is the pad, the same as before the first: a fixed `size` is the smallest a tile may be,
	// and what's left over is shared out across the columns.
	const tileW = $derived(width ? Math.max(1, (width - 2 * pad - (columns - 1) * gap) / columns) : (size ?? 32))
	const tileH = $derived(tileW / aspect)
	/** A caption under each tile: one line, or two in a narrow tile (its parts stacked, `.two`). */
	const twoLines = $derived(tileW < 140)
	const cellH = $derived(tileH + (caption ? (twoLines ? 34 : 20) : 0))
	const ROW = $derived(cellH + gap)

	type Row = { head: string; top: number } | { start: number; end: number; top: number }
	const layout = $derived.by(() => {
		const rows: Row[] = []
		const tops: number[] = []
		let y = pad / 2
		let at = 0
		for (const g of groups) {
			if (!g.items.length) continue
			if (g.label) {
				rows.push({ head: g.label, top: y })
				tops.push(y)
				y += HEAD
			}
			for (let i = 0; i < g.items.length; i += columns) {
				rows.push({ start: at + i, end: at + Math.min(g.items.length, i + columns), top: y })
				tops.push(y)
				y += ROW
			}
			at += g.items.length
		}
		tops.push(y)
		return { rows, tops, end: y, height: y + (more ? ROW : 0) + pad / 2 }
	})
	/**
	 * Masonry: each tile at its own shape, put in the shortest column of its group (a group starts
	 * level, under its heading). Very wide or tall results are held to between a third and three times
	 * as tall as wide, so one picture never takes the whole view.
	 */
	type Brick = { x: number; y: number; h: number; col: number }
	const bricks = $derived.by(() => {
		if (!masonry) return null
		const cells: Brick[] = []
		const heads: { head: string; top: number }[] = []
		const extra = cellH - tileH
		let y = pad / 2
		for (const g of groups) {
			if (!g.items.length) continue
			if (g.label) {
				heads.push({ head: g.label, top: y })
				y += HEAD
			}
			const cols = Array.from({ length: columns }, () => y)
			for (const it of g.items) {
				let c = 0
				for (let k = 1; k < columns; k++) if (cols[k] < cols[c] - 0.5) c = k
				const a = itemAspect?.(it) || aspect
				const h = Math.min(tileW * 3, Math.max(tileW / 3, tileW / a)) + extra
				cells.push({ x: c * (tileW + gap), y: cols[c], h, col: c })
				cols[c] += h + gap
			}
			y = Math.max(...cols)
		}
		return { cells, heads, end: y, height: y + (more ? ROW : 0) + pad / 2 }
	})
	/** Where the grid ends (the next page's placeholders go there) and its whole height. */
	const end = $derived(bricks ? bricks.end : layout.end)
	const height = $derived(bricks ? bricks.height : layout.height)
	/** Masonry's tiles in or near the view (a view above and below), by index. */
	const nearView = $derived(bricks ? bricks.cells.flatMap((c, i) => (c.y + c.h >= scrollTop - viewport && c.y <= scrollTop + 2 * viewport ? [i] : [])) : [])
	/** A tile's top and bottom in the grid. */
	function spanOf(i: number): [number, number] | null {
		if (bricks) {
			const c = bricks.cells[i]
			return c ? [c.y, c.y + c.h + gap] : null
		}
		const r = layout.rows[rowOf[i]]
		return r ? [r.top, r.top + ROW] : null
	}
	/** The row each tile is in. */
	const rowOf = $derived.by(() => {
		const out = new Int32Array(items.length)
		layout.rows.forEach((r, ri) => {
			if ('start' in r) for (let i = r.start; i < r.end; i++) out[i] = ri
		})
		return out
	})
	const win = $derived(windowOfTops(scrollTop, viewport, layout.tops, 4))

	$effect(() => {
		const el = scroller
		if (!el) return
		const ro = new ResizeObserver(() => {
			width = el.clientWidth
			viewport = el.clientHeight
		})
		ro.observe(el)
		return () => ro.disconnect()
	})

	// Near the end: the next page.
	$effect(() => {
		if (!more || busy || loadingMore || moreError || !onmore || !width) return
		if (scrollTop + viewport * 2 >= end) onmore()
	})

	// The active tile (the search field's cursor) and whether keys put it there.
	let active = $state(-1)
	let keyboard = $state(false)
	/** The active tile for the search's aria-activedescendant, only while its row is drawn: it never names a tile that isn't on the page. */
	const activeShown = $derived(active >= 0 && (bricks ? nearView.includes(active) : rowOf[active] >= win.start && rowOf[active] < win.end) ? active : -1)
	const chosenIndex = $derived(chosen == null ? -1 : items.findIndex((it) => key(it) === chosen))
	// A new list starts at the chosen tile, else the first; scrolled to the top.
	$effect(() => {
		void version
		const start = untrack(() => (items.length ? Math.max(0, query.trim() ? 0 : chosenIndex) : -1))
		active = start
		keyboard = false
		if (scroller) scroller.scrollTop = 0
		scrollTop = 0
		// Once the grid has its width (its columns), the chosen tile is scrolled into view, with a
		// whole row above it on the top edge rather than a row cut in half (openOffset).
		if (start > 0) void tick().then(() => requestAnimationFrame(() => active === start && openAt(start)))
	})

	function openAt(i: number) {
		const el = scroller
		if (!el) return
		const span = bricks && spanOf(i)
		if (span) el.scrollTop = Math.max(0, span[0] - 24)
		else el.scrollTop = openOffset({ tops: layout.tops, row: rowOf[i], viewport: el.clientHeight, height: layout.height, fade: 24 })
		scrollTop = el.scrollTop
	}

	function reveal(i: number) {
		const el = scroller
		const span = spanOf(i)
		if (!el || !span) return
		const [top, bottom] = span
		const fade = 24
		if (top - fade < el.scrollTop) el.scrollTop = Math.max(0, top - fade)
		else if (bottom + fade > el.scrollTop + el.clientHeight) el.scrollTop = bottom + fade - el.clientHeight
		// The window follows now, not at the scroll event a frame later, so the tile is drawn at once.
		scrollTop = el.scrollTop
	}
	function moveTo(i: number) {
		if (i < 0 || i >= items.length) return
		active = i
		keyboard = true
		reveal(i)
		onactive?.(items[i])
	}
	// The footer opening (Look closer) makes the list shorter: the active tile stays in view.
	$effect(() => {
		if (!footer) return
		const i = untrack(() => active)
		if (i >= 0) void tick().then(() => requestAnimationFrame(() => reveal(i)))
	})
	/** Where an arrow key goes from the active tile: across, or to the same column in the next row of tiles. */
	function gridStep(k: GridKey): number {
		const n = items.length
		if (k === 'ArrowLeft') return Math.max(0, active - 1)
		if (k === 'ArrowRight') return Math.min(n - 1, active + 1)
		if (bricks) {
			// The tile above or below in the same column, else the nearest one in the next group.
			const here = bricks.cells[active]
			if (!here) return active
			const down = k === 'ArrowDown'
			let best = -1
			bricks.cells.forEach((c, i) => {
				if (i === active || (down ? c.y <= here.y : c.y >= here.y)) return
				const score = Math.abs(c.y - here.y) + (c.col === here.col ? 0 : 1e6 + Math.abs(c.col - here.col))
				const old = bricks.cells[best]
				if (best < 0 || score < Math.abs(old.y - here.y) + (old.col === here.col ? 0 : 1e6 + Math.abs(old.col - here.col))) best = i
			})
			return best < 0 ? active : best
		}
		const rows = layout.rows
		const here = rows[rowOf[active]]
		if (!here || !('start' in here)) return active
		const col = active - here.start
		const step = k === 'ArrowDown' ? 1 : -1
		for (let ri = rowOf[active] + step; ri >= 0 && ri < rows.length; ri += step) {
			const r = rows[ri]
			if ('start' in r) return Math.min(r.end - 1, r.start + col)
		}
		return active
	}
	const tileEl = (i: number) => scroller?.querySelector<HTMLElement>(`#${CSS.escape(optionId(listId, i))}`) ?? null
	function onkeydown(e: KeyboardEvent) {
		if (onmenu && isContextMenuKey(e)) {
			const it = items[active]
			const el = it && tileEl(active)
			if (!it || !el) return
			e.preventDefault()
			e.stopPropagation()
			onmenu(it, el, true)
			return
		}
		if (looking && onlookend && (e.key === 'Escape' || (e.key === ' ' && !e.altKey && !e.ctrlKey && !e.metaKey))) {
			e.preventDefault()
			e.stopPropagation()
			onlookend()
			return
		}
		if (e.key === 'Escape') {
			if (!query) return
			e.preventDefault()
			e.stopPropagation()
			query = ''
			return
		}
		if (e.key === ' ' && onlook && keyboard && !e.altKey && !e.ctrlKey && !e.metaKey) {
			const it = items[active]
			const el = it && tileEl(active)
			if (!it || !el) return
			e.preventDefault()
			e.stopPropagation()
			onlook(it, el)
			return
		}
		const k = listKey(e, {
			active: Math.max(0, active),
			count: items.length,
			typed: !!query,
			mac: /Mac|iPhone|iPad/.test(navigator.platform),
			pageRows: () => Math.max(1, Math.floor(viewport / ROW) - 1) * columns,
			grid: gridStep,
		})
		if (!k) return
		e.preventDefault()
		if ('to' in k) moveTo(k.to)
		else pick(active)
	}
	function pick(i: number) {
		const it = items[i]
		if (!it) return
		active = i
		onpick(it)
	}

	$effect(() => {
		// Not on a touch screen, where focusing the search would bring up the keyboard over the grid.
		if (!autofocus || !input || matchMedia('(pointer: coarse)').matches) return
		const frame = requestAnimationFrame(() => input?.focus({ preventScroll: true }))
		return () => cancelAnimationFrame(frame)
	})

	/** Focus the search field (after a menu closes). */
	export function focus() {
		input?.focus({ preventScroll: true })
	}
</script>

{#snippet cellOf(i: number, it: T)}
	<div class="parasol-source-cell" role="presentation">
		<!-- Keys are handled in the search field (aria-activedescendant); tiles take the pointer. -->
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div
			{...optionProps(listId, i, { selected: i === active })}
			tabindex="-1"
			aria-label={name(it)}
			aria-current={i === chosenIndex || undefined}
			aria-describedby={caption ? `${optionId(listId, i)}-caption` : undefined}
			class="parasol-source-tile"
			class:lit={i === active}
			class:ring={i === active && keyboard && inSearch}
			class:chosen={i === chosenIndex}
			data-index={i}
			data-key={key(it)}
			data-testid="{testid}-tile"
			onpointerdown={(e) => e.preventDefault()}
			onclick={() => pick(i)}
			oncontextmenu={onmenu &&
				((e) => {
					e.preventDefault()
					active = i
					onmenu(it, { x: e.clientX, y: e.clientY }, false)
				})}
			{@attach tooltips && shellTooltip(name(it))}>
			{@render tile(it)}
		</div>
		<!-- For the pointer: the listbox holds only options, and the keyboard opens the same menu with onmenu. -->
		{#if menu}<div class="parasol-source-menu" class:lit={i === active} aria-hidden="true">{@render menu(it)}</div>{/if}
		<!-- Read out as the tile's description (aria-describedby); its links are for the pointer, the menu has the credit for keys. -->
		{#if caption}<div class="parasol-source-caption" class:two={twoLines} id="{optionId(listId, i)}-caption" aria-hidden="true" data-testid="{testid}-caption" onpointerdown={(e) => e.preventDefault()}>{@render caption(it)}</div>{/if}
	</div>
{/snippet}

<div class="parasol-source-grid {className}" data-testid={testid}>
	<div class="parasol-source-bar">
		<label class="parasol-source-field">
			<ParasolIcon name="lucide:search" class="size-3.5 shrink-0 text-muted-foreground" />
			<!-- focus-ok: the field's own border shows focus (the label's focus-within) -->
			<input bind:this={input} bind:value={query} type="search" autocomplete="off" spellcheck="false" {placeholder} {...comboboxProps({ listId, activeIndex: activeShown, label: searchLabel ?? placeholder })} data-testid="{testid}-search" {onkeydown} onfocus={() => (inSearch = true)} onblur={() => (inSearch = false)} />
			{#if query}
				<button type="button" class="parasol-source-clear parasol-focus" aria-label="Clear the search" onclick={() => ((query = ''), input?.focus())}><ParasolIcon name="lucide:x" class="size-3.5" /></button>
			{/if}
		</label>
		{#if bar}{@render bar()}{/if}
	</div>

	<!-- A Tab stop of its own, so the scrolling list can be scrolled from the keyboard too (axe scrollable-region-focusable): the arrows still drive the tiles from the search field. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (a region that scrolls has to take focus to be scrolled with the keys) -->
	<div class="parasol-source-list parasol-focus" tabindex="0" role="region" aria-label="{label} results" bind:this={scroller} onscroll={(e) => (scrollTop = (e.currentTarget as HTMLElement).scrollTop)} {@attach listFade()}>
		<!-- focus-ok: the active tile is the cursor (aria-activedescendant) and gets the ring while keys drive -->
		<div
			id={listId}
			role="listbox"
			tabindex="-1"
			aria-label={label}
			aria-busy={busy || loadingMore || undefined}
			class="parasol-source-sizer"
			style:height="{items.length ? height : 0}px"
			style:--tile-w="{tileW}px"
			style:--tile-h="{tileH}px"
			style:--cell-h="{cellH}px"
			style:--gap="{gap}px"
			style:--pad="{pad}px"
			{@attach pointerIntent({
				resetOn: query,
				onhover: (el) => {
					active = Number(el.dataset.index)
					keyboard = false
				},
			})}>
			{#if bricks}
				{#each bricks.heads as h (h.top)}
					{#if h.top + HEAD >= scrollTop - viewport && h.top <= scrollTop + 2 * viewport}<div class="parasol-source-heading" style:top="{h.top}px" aria-hidden="true">{h.head}</div>{/if}
				{/each}
				{#each nearView as i (i)}
					{@const c = bricks.cells[i]}
					<div class="parasol-source-brick" role="presentation" style:top="{c.y}px" style:left="calc(var(--pad) + {c.x}px)" style:--tile-h="{c.h - (cellH - tileH)}px">
						{@render cellOf(i, items[i])}
					</div>
				{/each}
			{:else}
			{#each layout.rows.slice(win.start, win.end) as r (r.top)}
				{#if 'head' in r}
					<div class="parasol-source-heading" style:top="{r.top}px" aria-hidden="true">{r.head}</div>
				{:else}
					<div class="parasol-source-row" role="presentation" style:top="{r.top}px" style:--columns={columns}>
						{#each { length: r.end - r.start } as _, k (r.start + k)}
							{@const i = r.start + k}
							{@const it = items[i]}
							{@render cellOf(i, it)}
						{/each}
					</div>
				{/if}
			{/each}
			{/if}
			{#if more && items.length}
				<div class="parasol-source-row parasol-source-more" role="presentation" style:top="{end}px" style:--columns={columns}>
					{#if moreError}
						<span class="parasol-source-more-error" role="presentation">{moreError}</span>
					{:else}
						{#each { length: columns } as _, i (i)}<span class="parasol-source-ghost" aria-hidden="true"></span>{/each}
					{/if}
				</div>
			{/if}
		</div>
		{#if moreError && onretry}
			<div class="parasol-source-empty"><Button variant="outline" size="sm" onclick={onretry}>Try again</Button></div>
		{/if}
		{#if !items.length}
			<div class="parasol-source-empty">
				{#if busy}
					<div class="parasol-source-skeleton" aria-hidden="true" style:--columns={columns} style:--tile-w="{tileW}px" style:--tile-h="{tileH}px" style:--gap="{gap}px">
						{#each { length: Math.min(columns * 4, 24) } as _, i (i)}<span></span>{/each}
					</div>
				{:else if error}
					<span class="text-destructive-text" role="alert">{error}</span>
					{#if onretry}<Button variant="outline" size="sm" onclick={onretry}>Try again</Button>{/if}
				{:else if empty}
					{@render empty()}
				{:else}
					{emptyText}
				{/if}
			</div>
		{/if}
	</div>
	{#if footer}{@render footer()}{/if}
</div>

<style>
	.parasol-source-grid {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}
	/* The search, with whatever sits beside it at its height and corners. */
	.parasol-source-bar {
		display: flex;
		flex: none;
		gap: var(--parasol-space-1-5);
		padding: var(--parasol-space-2) var(--parasol-space-2) var(--parasol-space-1);
	}
	/* In a dialog with its own close button in the top corner: the bar keeps clear of it. */
	:global([data-slot='dialog-content']:has(> [data-slot='dialog-close'])) .parasol-source-bar {
		padding-inline-end: calc(var(--parasol-space-2) + 2rem);
	}
	.parasol-source-field {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--parasol-space-2);
		min-width: 0;
		height: 2rem;
		padding: 0 var(--parasol-space-2);
		/* A search field (design rule 8): a subtle line, darker on hover, the focus grey at 2px on focus. */
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-6);
		transition: border-color var(--parasol-duration-fast) ease-out;
		@media (hover: hover) {
			&:hover {
				border-color: var(--input-hover);
			}
		}
		&:focus-within {
			border-color: var(--input-focus);
			box-shadow: inset 0 0 0 1px var(--input-focus);
		}
		input {
			flex: 1;
			min-width: 0;
			background: transparent;
			outline: none;
			font-size: var(--parasol-type-body);
			text-overflow: ellipsis;
			/* iOS zooms into a field under 16px when it takes focus (rule 76). */
			@media (pointer: coarse) {
				font-size: max(1rem, var(--parasol-type-body));
			}
			&::placeholder {
				color: var(--muted-foreground);
			}
			&::-webkit-search-cancel-button {
				display: none;
			}
		}
	}
	.parasol-source-clear {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		margin-inline-end: calc(-1 * var(--parasol-space-1));
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		@media (hover: hover) {
			&:hover {
				color: var(--foreground);
				background: var(--parasol-tint-hover);
			}
		}
	}
	.parasol-source-list {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		/* Room for the scroll bar is kept even when the list fits: otherwise a list that only just
		   overflows narrows the tiles when its bar shows, then (in Masonry, shorter now) fits again,
		   and the two flip back and forth several times a second. */
		scrollbar-gutter: stable;
		overscroll-behavior: none;
		overflow-anchor: none;
	}
	.parasol-source-sizer {
		position: relative;
	}
	.parasol-source-heading {
		position: absolute;
		inset-inline: 0;
		display: flex;
		align-items: flex-end;
		height: 28px;
		padding: 0 calc(var(--pad) + var(--parasol-space-1)) var(--parasol-space-1);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		font-weight: 500;
	}
	.parasol-source-row {
		position: absolute;
		inset-inline: var(--pad);
		display: grid;
		grid-template-columns: repeat(var(--columns), var(--tile-w));
		gap: var(--gap);
		height: var(--cell-h, var(--tile-h));
	}
	.parasol-source-cell {
		position: relative;
		min-width: 0;
	}
	/* Masonry: a tile placed by its own top and column. */
	.parasol-source-brick {
		position: absolute;
		width: var(--tile-w);
	}
	/* A credit under a tile: one muted line; a part that may be cut short takes min-width: 0 and an ellipsis. */
	.parasol-source-caption {
		display: flex;
		height: 20px;
		padding-inline: var(--parasol-space-1);
		overflow: hidden;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		line-height: 20px;
		white-space: nowrap;
		&.two {
			flex-direction: column;
			height: 34px;
			padding-top: 2px;
			line-height: 16px;
		}
		:global(a) {
			color: inherit;
			text-decoration: underline;
			text-decoration-color: color-mix(in oklab, currentColor 40%, transparent);
			text-underline-offset: 2px;
			@media (hover: hover) {
				&:hover {
					color: var(--foreground);
				}
			}
		}
	}
	/* Tiles take the icon radius (6px) inside the popover's 8px (Parasol UI's radius rule). */
	.parasol-source-tile {
		display: grid;
		place-items: center;
		width: var(--tile-w);
		height: var(--tile-h);
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		color: var(--foreground);
		cursor: pointer;
		> :global(*) {
			max-width: 100%;
		}
		&.chosen {
			background: var(--parasol-tint-active);
		}
		&.lit {
			background: var(--parasol-tint-hover);
		}
		&.chosen.lit {
			background: var(--parasol-tint-active);
		}
		&.ring {
			box-shadow: 0 0 0 2px var(--ring);
		}
	}
	/* A tile's ⋯ menu: on hover, on the active tile, and while it's open. */
	.parasol-source-menu {
		position: absolute;
		top: var(--parasol-space-1);
		right: var(--parasol-space-1);
		opacity: 0;
		transition: opacity var(--parasol-duration-fast) ease-out;
		&.lit,
		&:has([data-state='open']) {
			opacity: 1;
		}
	}
	.parasol-source-cell:hover .parasol-source-menu,
	.parasol-source-cell:focus-within .parasol-source-menu {
		opacity: 1;
	}
	.parasol-source-ghost,
	.parasol-source-skeleton span {
		width: var(--tile-w);
		height: var(--tile-h);
		border-radius: var(--parasol-radius-6);
		background: var(--muted);
		animation: parasol-source-pulse 1.2s ease-in-out infinite alternate;
	}
	.parasol-source-more-error {
		grid-column: 1 / -1;
		align-self: center;
		color: var(--destructive-text);
		font-size: var(--parasol-type-label);
		text-align: center;
	}
	.parasol-source-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-4) var(--parasol-space-3);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		text-align: center;
	}
	.parasol-source-skeleton {
		display: grid;
		grid-template-columns: repeat(var(--columns), var(--tile-w));
		gap: var(--gap);
		margin-top: calc(-1 * var(--parasol-space-3));
	}
	@keyframes parasol-source-pulse {
		to {
			opacity: 0.5;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-source-ghost,
		.parasol-source-skeleton span {
			animation: none;
		}
	}
</style>
