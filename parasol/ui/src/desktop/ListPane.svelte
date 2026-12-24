<!--
  The middle column of an inbox-style app: a listbox of rich rows (draw each with ListRow), one
  selected (a tint, design rule 6). Use it for rows that are *things* you open (messages,
  contacts, files, records); a table of values you compare by column is DataTable. A list longer
  than 120 rows renders only the rows in view (@parasolui/ui/list), so thousands stay fast (rule 39).
  Every row is the same height: `rowHeight` is a CSS length, measured once.

  Keyboard (rules 20, 25, 26): ↑ ↓ PageUp PageDown Home End move the selection and keep the next
  row peeking; ↵ opens the row (`onopen`, whose `via` is 'key'; a click's is 'click'). The list is
  one Tab stop. A search field drives it as a combobox: ListSearch with the same `listId`, and the ListPane bound as its `list`, so the arrows
  work while the caret stays in the field. The pointer takes the hover only after a real move
  (rule 21), and a new `query` scrolls back to the top (rule 22) and says how
  many rows it left to a screen reader ("3 results", "No results").

  Row actions (a star, an archive) are `actions`, never a button inside the row: a row is an
  option, and an option can't hold one (row-actions.ts). ListPane draws them at the row's end for
  the pointer and runs them on the selected row with their keys.

  `triage` (flourish 109, off by default) is for working down a queue, as in Gmail and Superhuman:
  J and K step down and up like ↓ ↑ (from the list, never from a field), and when the selected row
  leaves the list (an archive action with the key E, say) the row after it is selected, not the
  first, so the next one is ready.

  `heading` splits the list into sections, as Mail's and Notes' lists do (Pinned, Today, Attachments):
  give it an item's heading text, and that item is drawn as a heading row, `headingHeight` tall, in
  place of a row. A heading is not an option: the keys and `autoSelect` skip it, a click does
  nothing, and each row under it is described by it for a screen reader.

  It sets `--parasol-list-edge` and `--parasol-list-edge-end`: the inset from the pane's sides to the rows'
  highlight. ListSearch's wrapper and ListHeader use them too, so the column has one edge (rule 37).
  `--parasol-list-edge-block` (app.css) is the space above the first row and below the last.

    <ListHeader title="Inbox" count="1,204" />
    <div class="search"><ListSearch bind:value={query} list={pane} listId="inbox" activeIndex={i} label="Search mail" /></div>
    <ListPane bind:this={pane} items={shown} key={(m) => m.id} bind:selected label="Messages" listId="inbox" {query} onopen={open}>
      {#snippet row(m)}<ListRow title={m.from} meta={m.date}>…</ListRow>{/snippet}
      {#snippet empty()}<EmptyState … />{/snippet}
    </ListPane>
-->
<script lang="ts" generics="T">
	import Skeleton from './Skeleton.svelte'
	import ParasolIcon from '../icon.svelte'
	import { formatKey, inField } from '../actions'
	import { resultsAnnouncer } from '../announce'
	import { kitHost } from '../host'
	import { isMacOs } from '../shortcut-keys'
	import { rowActionForKey, rowActionsDescription, type RowAction } from './row-actions'
	import { shellTooltip } from './shellTooltip.svelte'
	import { listKeyMove, moveIndex, optionProps } from '../listbox-combobox'
	import { edgeFadeOptions, listEdge, listFade, type EdgeFade } from '../list-fade'
	import { pointerIntent } from '../pointer-intent'
	import { searchScrollsToTop } from '../search-scroll'
	import { untrack, type Snippet } from 'svelte'
	import { pageRows, revealOffset, revealSpan, windowOf, windowOfTops } from '../virtual'

	let {
		items,
		key,
		row,
		selected = $bindable(null),
		rowHeight = '3.5rem',
		label,
		listId = `parasol-list-${Math.random().toString(36).slice(2, 8)}`,
		loading = false,
		loadingRows = 12,
		skeleton,
		empty,
		query,
		autoSelect = false,
		onopen,
		actions,
		triage = false,
		edgeFade = true,
		heading,
		headingHeight = '2rem',
	}: {
		/** The rows' items, in order. */
		items: T[]
		/** An item's unique id, used for `selected`. */
		key: (item: T) => string
		/** One row's content. ListPane draws the option around it (selection, hover, focus). */
		row: Snippet<[T, { selected: boolean; index: number }]>
		/** The selected row's key, or null. Bindable. */
		selected?: string | null
		/** Every row's height, a CSS length (default 3.5rem: a thumbnail and two lines). */
		rowHeight?: string
		/** The listbox's accessible name. */
		label: string
		/** The listbox's id, for a search field's aria-controls (ListSearch). */
		listId?: string
		/** Shows skeleton rows in place of the items. */
		loading?: boolean
		/** How many skeleton rows show while loading. Default: 12. */
		loadingRows?: number
		/** A loading row; the default is a thumbnail and two lines. */
		skeleton?: Snippet
		/** Shown in place of the rows when there are none. */
		empty?: Snippet
		/** The search text: a change scrolls back to the top (rule 22). */
		query?: string
		/**
		 * Select the first row whenever nothing (or a row no longer in `items`) is selected, so a
		 * side-by-side detail pane is never empty (rule 48). Turn it off while the detail is a separate
		 * screen (a stacked MasterDetail: `autoSelect={!stacked}`), where a selection would open it.
		 */
		autoSelect?: boolean
		/** ↵ on the selected row, or a click on a row; `via` says which ('key' or 'click'). */
		onopen?: (item: T, via: 'click' | 'key') => void
		/** A row's actions, drawn at its end for the pointer and run on the selected row by their keys. */
		actions?: (item: T) => RowAction[]
		/** J / K step the selection, and a row that leaves the list hands its place to the next (flourish 109). */
		triage?: boolean
		/** Fade the list's clipped ends (listFade). On by default, as a narrow list's are. `{ fade, gap }` also sets a gap between the list and its container's top and bottom (listFade). */
		edgeFade?: EdgeFade
		/** An item's section heading text: an item it returns text for is drawn as a heading row, not an option. */
		heading?: (item: T) => string | null | undefined
		/** A heading row's height, a CSS length (default 2rem). */
		headingHeight?: string
	} = $props()

	const mac = $derived(isMacOs(kitHost().os?.()))
	const keyText = (binding: string) => formatKey(binding, mac)

	let scroller = $state<HTMLElement | null>(null)
	let probe = $state(0)
	let headProbe = $state(0)
	let viewport = $state(0)
	let scrollTop = $state(0)
	/** The list's padding above the first row and below the last, px (--parasol-list-edge-block). */
	let edge = $state(0)
	$effect(() => {
		if (scroller && viewport && probe) edge = parseFloat(getComputedStyle(scroller).paddingTop) || 0
	})

	const keys = $derived(items.map(key))
	/** Each item's heading text, or null for a row. */
	const heads = $derived(heading ? items.map((item) => heading(item) || null) : null)
	/** The items that are options (rows, not headings), by index in `items`. */
	const options = $derived(heads ? items.flatMap((_, i) => (heads[i] === null ? [i] : [])) : items.map((_, i) => i))
	// How many rows a search left, for a screen reader: the search field keeps the focus.
	const sayResults = resultsAnnouncer()
	$effect(() => sayResults(query?.trim() ?? '', options.length, { waiting: loading }))
	/** An item's place among the options, -1 for a heading. */
	const place = $derived.by(() => {
		const at = new Map<number, number>()
		options.forEach((i, n) => at.set(i, n))
		return at
	})
	/** The heading over each item: its index, or -1 before the first. */
	const under = $derived.by(() => {
		let h = -1
		return heads ? heads.map((t, i) => (t === null ? h : (h = i))) : null
	})
	const index = $derived.by(() => {
		const i = selected === null ? -1 : keys.indexOf(selected)
		return heads && i >= 0 && heads[i] !== null ? -1 : i
	})
	/** Each item's top, with one more entry for the end, when headings make the heights differ. */
	const tops = $derived.by(() => {
		if (!heads?.some((h) => h !== null)) return null
		const t = [0]
		for (const h of heads) t.push(t[t.length - 1] + (h === null ? probe : headProbe))
		return t
	})
	const win = $derived(tops ? windowOfTops(scrollTop - edge, viewport, tops) : windowOf(scrollTop - edge, viewport, probe, items.length))
	const shown = $derived(items.slice(win.start, win.end))

	function scrollTo(i: number) {
		if (!scroller || !probe) return
		const fade = listEdge(scroller)
		// Where the list is scrolled, as its scroll events last said: reading scroller.scrollTop
		// here, just after rows were added (a new note), made the browser lay the page out again.
		const at = untrack(() => scrollTop)
		let top: number | null
		if (tops) {
			const max = Math.max(0, tops[items.length] + 2 * edge - viewport)
			const n = place.get(i) ?? -1
			if (n === 0) top = at === 0 ? null : 0
			else if (n === options.length - 1) top = at >= max ? null : max
			else top = revealSpan({ top: edge + tops[i], bottom: edge + tops[i + 1], scrollTop: at, viewport, fade, max })
		} else top = revealOffset(i, { scrollTop: at, viewport, rowHeight: probe, count: items.length, edge, fade })
		if (top !== null) scroller.scrollTop = scrollTop = top
	}

	/** Pick the row at `i` and bring it into view. */
	function pick(i: number) {
		const k = keys[i]
		if (k === undefined) return
		selected = k
		scrollTo(i)
	}

	/**
	 * A key from the list or from its search field. Returns true when the list used it. Home and End
	 * stay the field's (they move the caret) unless `homeEnd`.
	 */
	export function keydown(event: KeyboardEvent, { homeEnd = false }: { homeEnd?: boolean } = {}): boolean {
		if (loading || !options.length) return false
		const action = actions && index >= 0 ? rowActionForKey(actions(items[index]), event) : undefined
		if (action) {
			event.preventDefault()
			action.run()
			return true
		}
		if (event.key === 'Enter' && index >= 0 && !event.metaKey && !event.ctrlKey && !event.altKey) {
			event.preventDefault()
			onopen?.(items[index], 'key')
			return true
		}
		const move = listKeyMove(event, { homeEnd }) ?? (triage ? triageMove(event) : null)
		if (move === null) return false
		event.preventDefault()
		pick(options[moveIndex(place.get(index) ?? -1, move, options.length, { loop: false, pageSize: pageRows(viewport, probe) })])
		return true
	}

	/** J and K, bare, from the list (in a field they type). */
	function triageMove(event: KeyboardEvent): 1 | -1 | null {
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || inField(event.target)) return null
		const k = event.key.toLowerCase()
		return k === 'j' ? 1 : k === 'k' ? -1 : null
	}

	/** Focus the list (its selected row is the active one). */
	export function focus() {
		scroller?.focus({ preventScroll: true })
	}

	/** Scroll the selected row into view (after the list was hidden, or the rows changed). */
	export function reveal() {
		if (index >= 0) scrollTo(index)
	}

	/** Where the selected row was, for `triage`: when it leaves the list, the row now in its place takes over. */
	let lastIndex = -1
	$effect(() => {
		if (index >= 0) lastIndex = index
	})
	$effect(() => {
		if (loading || !options.length) return
		if (triage && selected !== null && index < 0 && lastIndex >= 0) {
			// The row now in its place, or the last one when it was last (a heading is passed over).
			const at = Math.min(lastIndex, keys.length - 1)
			selected = keys[options.find((i) => i >= at) ?? options[options.length - 1]]
		} else if (autoSelect && (selected === null || index < 0)) selected = keys[options[0]]
	})

	// A selection made elsewhere (‹ › in the detail pane, a link) scrolls into view. A click doesn't:
	// the row under the pointer stays where it is.
	let clicked: string | null = null
	$effect(() => {
		const i = index
		if (i < 0) return
		if (selected === clicked) {
			clicked = null
			return
		}
		queueMicrotask(() => scrollTo(i))
	})

	function click(k: string, item: T) {
		clicked = k
		selected = k
		onopen?.(item, 'click')
	}
	/** A click on a row: on one of its actions it runs that action and leaves the row as it was; anywhere else it picks and opens the row. */
	function press(e: MouseEvent, k: string, item: T, rowActions: RowAction[]) {
		const id = (e.target as Element | null)?.closest<HTMLElement>('.parasol-list-row-action')?.dataset.action
		const a = id ? rowActions.find((x) => x.id === id) : undefined
		if (!a) return click(k, item)
		e.stopPropagation()
		a.run()
	}
</script>

<div class="parasol-list-probe" aria-hidden="true" style:height={rowHeight} bind:clientHeight={probe}></div>
{#if heading}<div class="parasol-list-probe" aria-hidden="true" style:height={headingHeight} bind:clientHeight={headProbe}></div>{/if}

{#if loading}
	<div class="parasol-list parasol-scroll-inset" aria-busy="true" aria-label={label} role="listbox" tabindex="-1">
		{#each { length: loadingRows }, i (i)}
			<div class="parasol-list-row" style:height="{probe}px" aria-hidden="true">
				{#if skeleton}{@render skeleton()}{:else}
					<span class="parasol-list-skeleton">
						<Skeleton width="2.5rem" height="2.5rem" radius="var(--parasol-radius-8)" />
						<span class="parasol-list-skeleton-lines">
							<Skeleton width="{45 + ((i * 17) % 35)}%" />
							<Skeleton width="{20 + ((i * 11) % 20)}%" height="0.625rem" />
						</span>
					</span>
				{/if}
			</div>
		{/each}
	</div>
{:else if items.length === 0}
	<div class="parasol-list-empty">{@render empty?.()}</div>
{:else}
	<!-- focus-ok: an aria-activedescendant listbox; the selected row is the cursor, and the list draws an inset ring -->
	<div
		class="parasol-list parasol-scroll-inset"
		role="listbox"
		id={listId}
		aria-label={label}
		tabindex="0"
		aria-activedescendant={index >= 0 ? `${listId}-option-${index}` : undefined}
		bind:this={scroller}
		bind:clientHeight={viewport}
		onscroll={() => (scrollTop = scroller!.scrollTop)}
		onkeydown={(e) => keydown(e, { homeEnd: true })}
		{@attach pointerIntent({ resetOn: query })}
		{@attach searchScrollsToTop(query)}
		{@attach listFade(edgeFadeOptions(edgeFade))}
	>
		{#if heads}
			<!-- Every heading's text, always in the DOM (a windowed heading may not be), for the rows it describes. -->
			{#each heads as h, i (i)}{#if h !== null}<span id="{listId}-heading-{i}" hidden>{h}</span>{/if}{/each}
		{/if}
		<div class="parasol-list-track" style:height="{tops ? tops[items.length] : items.length * probe}px">
			<div class="parasol-list-window" style:transform="translateY({tops ? tops[win.start] : win.start * probe}px)">
				{#each shown as item, j (keys[win.start + j])}
					{@const i = win.start + j}
					{@const k = keys[i]}
					{@const head = heads ? heads[i] : null}
					{@const rowActions = head === null ? (actions?.(item) ?? []) : []}
					{@const keyed = rowActions.filter((a) => a.keys)}
					<!-- One element per item, a heading or a row, so a window swapped in after a jump inserts one node an item. -->
					<!-- A section's heading is not an option, so the keys pass it; the rows under it name it (aria-describedby). -->
					<!-- The listbox takes the keys (keydown above); a click picks and opens the row. -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						class={head === null ? 'parasol-list-row' : 'parasol-list-heading'}
						style:height="{head === null ? probe : headProbe}px"
						{...head === null ? optionProps(listId, i, { selected: k === selected, setsize: options.length, posinset: (place.get(i) ?? 0) + 1 }) : { 'aria-hidden': 'true', 'data-testid': 'list-heading' }}
						data-highlight={undefined}
						data-selected={(head === null && k === selected) || undefined}
						aria-keyshortcuts={keyed.length ? keyed.map((a) => a.keys).join(' ') : undefined}
						aria-describedby={head === null ? [under && under[i] >= 0 ? `${listId}-heading-${under[i]}` : '', keyed.length ? `${listId}-actions-${i}` : ''].filter(Boolean).join(' ') || undefined : undefined}
						onclick={head === null ? (e) => press(e, k, item, rowActions) : undefined}
					>
						{#if head !== null}
							<span class="parasol-list-heading-text">{head}</span>
						{:else}
							{@render row(item, { selected: k === selected, index: i })}
							{#if keyed.length}<span id="{listId}-actions-{i}" hidden>{rowActionsDescription(rowActions, keyText)}</span>{/if}
							{#if rowActions.length}
								<!-- For the pointer only: the keys run them, and the row describes them (row-actions.ts). A click on one is the row's (press). -->
								<span class="parasol-list-row-actions" aria-hidden="true">
									{#each rowActions as a (a.id)}
										<span
											class="parasol-list-row-action"
											data-action={a.id}
											data-active={a.pressed || undefined}
											{@attach shellTooltip({ text: a.label, keys: a.keys ? keyText(a.keys) : undefined })}
										>
											<ParasolIcon name={a.icon} class="size-3.5" />
										</span>
									{/each}
								</span>
							{/if}
						{/if}
					</div>
				{/each}
			</div>
		</div>
	</div>
{/if}

<style>
	.parasol-list-probe {
		position: absolute;
		visibility: hidden;
		pointer-events: none;
		width: 0;
	}
	:global(:root) {
		/* The inset from a list pane's sides to its rows' highlight and its search field. */
		--parasol-list-edge: var(--parasol-inset);
		/* The end side: the same, but never so little that the thumb comes within 4px of a row. */
		--parasol-list-edge-end: max(var(--parasol-list-edge), calc(var(--parasol-scrollbar-gutter) + 0.25rem));
	}
	.parasol-list {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overflow-x: hidden;
		overscroll-behavior: none;
		scrollbar-gutter: stable;
		/* One box edge for the pane (rule 37): the rows' highlight sits --parasol-list-edge in from both
		   sides, the scrollbar's gutter counted in the end side, so the thumb keeps clear of it
		   (rule 10). A search field or header above uses the same edge (ListSearch, ListHeader). */
		padding-inline: var(--parasol-list-edge) calc(var(--parasol-list-edge-end) - var(--parasol-scrollbar-gutter));
		padding-block: var(--parasol-list-edge-block);
		outline: none; /* focus-ok: the active row draws the ring while the list has focus-visible (rule 24) */
	}
	/* The ring goes on the selected row (below); the pane draws it only while no row is selected,
	   so focus still shows. */
	.parasol-list:focus-visible:not(:has(.parasol-list-row[data-selected])) {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-list-track {
		position: relative;
	}
	.parasol-list-window {
		will-change: transform;
	}
	.parasol-list-row {
		display: flex;
		align-items: center;
		box-sizing: border-box;
		padding: 0 0.5rem;
		border-radius: var(--parasol-radius-6);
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
	/* A section's heading: the sidebar label's look, its text on the rows' inset, sitting on the rows below it. */
	.parasol-list-heading {
		display: flex;
		align-items: flex-end;
		box-sizing: border-box;
		padding: 0 0.5rem var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		line-height: var(--parasol-leading-caption);
		font-weight: 500;
		color: var(--muted-foreground);
	}
	.parasol-list-heading-text {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-list-row-actions {
		display: flex;
		align-items: center;
		flex: none;
		gap: var(--parasol-space-0-5);
		margin-inline-start: var(--parasol-gap);
	}
	.parasol-list-row-action {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--parasol-control-h-xs);
		height: var(--parasol-control-h-xs);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		@media (hover: hover) {
			&:hover:not([data-active]) {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
		&[data-active] {
			color: var(--foreground-strong);
		}
	}
	.parasol-list:focus-visible .parasol-list-row[data-selected] {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-list-skeleton {
		display: flex;
		align-items: center;
		gap: var(--parasol-gap);
		width: 100%;
	}
	.parasol-list-skeleton-lines {
		display: grid;
		gap: 0.375rem;
		flex: 1;
	}
	.parasol-list-empty {
		display: flex;
		flex: 1;
		min-height: 0;
	}
</style>
