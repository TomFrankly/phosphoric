<!--
  A sidebar tree of any size: SidebarItem rows drawn as one flat list, only the rows near the screen
  (RowWindow, design rule 86), so a folder of ten thousand files opens and scrolls like one of ten.
  Nested SidebarItems draw every open row; use this where a tree can get long (a file tree, a
  workspace's pages). It goes where the rows would, inside a SidebarSection (or any list).

    <div {@attach sidebarTree({ drop })}>
      <SidebarSection label="Pages">
        <TreeList bind:this={list} roots={tree.children(null)} nodeKey={(n) => n.id}
          childrenOf={(n) => tree.children(n.id)} hasChildren={(n) => tree.hasChildren(n.id)}
          expanded={(n) => open.has(n.id)} onexpand={(row, on) => setOpen(row.key, on)} label={(n) => n.title}>
          {#snippet row(r, props)}
            <SidebarItem {...props} icon={r.node.icon} label={r.node.title} active={r.key === page} onclick={() => go(r.key)} />
          {/snippet}
        </TreeList>
      </SidebarSection>
    </div>

  The rows come from @parasolui/tree's `flattenTree`: every node whose parents are open, in order,
  each with its depth and its place. `childrenOf` is read only for open nodes, so lazy children load
  as rows open. The `row` snippet draws one row and spreads `props` on its SidebarItem: its indent
  and ARIA place (`level`, `posinset`, `setsize`, since most rows aren't in the page), its chevron
  (`expandable`, `expanded`, `ontoggle`) and `data-tree-node` (its key, which sidebarTree drags by;
  TreeList hands sidebarTree its rows, so a row never drops into its own rows, drawn or not).
  A row wrapped in a ContextMenu.Trigger spreads both.

  Keys, by the rows and not the page, so they reach rows that aren't drawn: ↑ ↓, → opens a row or
  steps into it, ← closes it or steps out to its parent, and with `label`, typed letters go to the
  next row that starts with them (the same letter again, the next one). ↑ on the first row and ↓ on
  the last are left alone, so a sidebarTree around the list carries on to the rows outside it, and
  Home and End are that walk's (the sidebar's first and last row, as with nested rows); with no
  sidebarTree around, they go to the list's own first and last. Page Up and Page Down scroll, as they
  do over nested rows.

  The row with focus (kept after focus leaves the list, so Tab or a closing menu comes back to it),
  the row being pressed or dragged, `pins` (a row being renamed) and the first and last rows stay
  drawn wherever the list scrolls. `reveal(key)` scrolls a row into view and can focus it (open its
  parents first: `pathKeys`); `rows()` is the flat list.

  It finds what scrolls from where it sits (the sidebar's body). Where nothing scrolls it draws
  every row. Rows are one height (the sidebar's row height); `measured` for rows of their own
  heights. Under `threshold` rows (150) everything draws, the same rows, keys and indents as nested
  SidebarItems. In a rail the rows nest as SidebarItem's do (a parent's rows open in a menu beside
  it), unwindowed: a rail shows only the top level.

  `expandable` marks nodes that open with nothing inside; open, `empty` says so under them
  ("No pages inside").
-->
<script lang="ts" module>
	import type { FlatRow } from '@parasolui/tree'

	/** What TreeList hands a row's snippet to spread on its SidebarItem. */
	export type TreeListRowProps = {
		'data-tree-node': string
		expanded: boolean
		ontoggle: (expanded: boolean) => void
		/** Flat (an open sidebar): the row's depth and its place among its siblings. */
		level?: number
		posinset?: number
		setsize?: number
		expandable?: boolean
		/** Nested (a rail): the rows under it. */
		children?: Snippet
		[key: symbol]: unknown
	}
	export type TreeListRow<T> = FlatRow<T>
</script>

<script lang="ts" generics="T">
	import { tick, untrack, type Snippet } from 'svelte'
	import { createAttachmentKey } from 'svelte/attachments'
	import { flatIndex, flatKeyMove, flatTypeahead, flattenTree } from '@parasolui/tree'
	import { RowWindow, type Part } from '../row-window.svelte'
	import { getSidebarMode } from './sidebar'
	import { flatRowsOf, scrollerOf } from './sidebar-tree'

	let {
		roots,
		nodeKey,
		childrenOf,
		hasChildren,
		expanded,
		expandable,
		onexpand,
		label,
		row,
		empty,
		pins = [],
		rail,
		measured = false,
		threshold = 150,
		overscan = 600,
	}: {
		/** The top-level nodes, in order. */
		roots: readonly T[]
		/** A node's key: unique in the tree, the row's `data-tree-node`. */
		nodeKey: (node: T) => string
		/** A node's children, in order. Read only for open nodes (and, in a rail, as its menus open). */
		childrenOf: (node: T) => readonly T[] | undefined
		/** Whether a node has children, without reading them (a closed row's chevron). Left out, they're read. */
		hasChildren?: (node: T) => boolean
		/** Whether a node is open. */
		expanded: (node: T, key: string) => boolean
		/** A node that opens with nothing inside (a page): open, `empty` shows under it. */
		expandable?: (node: T) => boolean
		/** A row opened or closed (its chevron, → or ←, a press on a row that only holds rows): keep it, so `expanded` answers with it. */
		onexpand: (row: FlatRow<T>, expanded: boolean) => void
		/** A row's text, for typed letters to find it by. */
		label?: (node: T) => string
		/** Draws one row: a SidebarItem with `props` spread on it. */
		row: Snippet<[row: FlatRow<T>, props: TreeListRowProps]>
		/** What an open row with nothing inside says under itself ("No pages inside"). */
		empty?: string
		/** Rows kept drawn wherever the list scrolls, by key (one being renamed). */
		pins?: readonly (string | null | undefined)[]
		/** Nest the rows as a rail does. Left out, the sidebar's own mode decides. */
		rail?: boolean
		/** Rows are of their own heights: each is measured as it draws. Off, every row is the sidebar's row height. */
		measured?: boolean
		/** Above this many rows, only those near the screen draw. */
		threshold?: number
		/** How far past the screen to draw, px. */
		overscan?: number
	} = $props()

	const mode = getSidebarMode()
	const nested = $derived(rail ?? mode() === 'rail')
	const flat = $derived(nested ? [] : flattenTree(roots, { key: nodeKey, children: childrenOf, hasChildren, expanded, expandable }))
	const at = $derived(flatIndex(flat))

	/** The row with focus and the row under a press (a drag's): both stay drawn. */
	let focused = $state<string | null>(null)
	let pressed = $state<string | null>(null)
	/** A row's height and the list's gap between rows, px, read from the page. */
	let rowH = $state(32)
	let rowGap = $state(1)
	/** Something scrolls the list; false once it's known nothing does (every row then draws). */
	let scrolls = $state(true)

	const win = untrack(
		() =>
			new RowWindow<FlatRow<T>>(
				() => flat,
				() => rowH + rowGap,
				{
					threshold,
					overscan,
					fixed: () => !measured,
					// The ends too: a walk from the rows around the list (sidebarTree's ↑ and ↓) lands on them.
					pins: () => [focused, pressed, flat[0]?.key, flat[flat.length - 1]?.key, ...pins],
				},
			),
	)
	/** What to draw: rows and the gaps that stand for the rest. */
	const drawn = $derived.by((): Part<FlatRow<T>>[] => (scrolls ? win.parts : flat.map((item) => ({ key: item.key, item }))))

	/** The flat rows as they show, in order (sidebarTree's `flat`). Empty in a rail. */
	export function rows(): readonly FlatRow<T>[] {
		return flat
	}

	let list: HTMLElement | null = null
	const find = (key: string) => list?.querySelector<HTMLElement>(`[data-tree-node="${CSS.escape(key)}"]`) ?? null

	/**
	 * Scrolls a row into view, and focuses it with `focus`. False when it isn't showing (a parent
	 * is closed: open the row's `pathKeys` first, then call this).
	 */
	export async function reveal(key: string, opts: { focus?: boolean } = {}): Promise<boolean> {
		await tick()
		if (nested) {
			const el = find(key)
			el?.scrollIntoView({ block: 'nearest' })
			if (el && opts.focus) el.focus({ preventScroll: true })
			return !!el
		}
		if (!at.has(key)) return false
		// Pinned first, so the row is drawn where it belongs before anything scrolls to it.
		if (opts.focus) focused = key
		await tick()
		await win.reveal(key, () => find(key))
		if (opts.focus) find(key)?.focus({ preventScroll: true })
		return true
	}

	const ours = (target: EventTarget | null) => {
		const el = (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-tree-node]')
		const key = el?.dataset.treeNode
		return el && key !== undefined && at.has(key) ? { el, key } : null
	}

	/** Letters typed in quick succession, and when the last one was. */
	let typed = { text: '', when: 0 }
	/** The keys the list takes from the rows: Home and End only with no sidebarTree around (its walk has them). */
	const KEYS = new Set(['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'])
	function onkey(e: KeyboardEvent) {
		if (nested || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return
		const from = ours(e.target)
		// On the row itself, not a field or a button beside it.
		if (!from || from.el !== e.target) return
		const i = at.get(from.key)!
		// A key on a row means it has focus, whatever focus events the page did or didn't get.
		if (focused !== from.key) focused = from.key
		const walked = (e.key === 'Home' || e.key === 'End') && !!list?.closest('[data-sidebar-tree]')
		const move = e.shiftKey || walked || !KEYS.has(e.key) ? null : flatKeyMove(flat, i, e.key)
		if (move) {
			e.preventDefault()
			if ('focus' in move) void reveal(flat[move.focus].key, { focus: true })
			else onexpand(flat[i], move.expand)
			return
		}
		if (!label || e.key.length !== 1 || e.key === ' ') return
		const now = e.timeStamp
		typed = { text: now - typed.when < 600 ? typed.text + e.key : e.key, when: now }
		const to = flatTypeahead(flat, i, typed.text, (r) => label(r.node))
		if (to < 0) return
		e.preventDefault()
		if (to !== i) void reveal(flat[to].key, { focus: true })
	}

	/** On the list's first element: finds the list and what scrolls it, and listens there for the rows. */
	function setup(el: HTMLElement) {
		const ul = el.parentElement
		if (!ul) return
		list = ul
		rowGap = parseFloat(getComputedStyle(ul).rowGap) || 0
		const sc = scrollerOf(el)
		scrolls = !!sc
		// Untracked: the window reads and sets where the list starts as it places itself.
		const offBody = untrack(() => win.body(el))
		const offScroll = sc ? win.scroller(sc) : null
		const offFlat = flatRowsOf(ul, () => (nested ? undefined : flat))
		/** The row a focused element belongs to (the row, or its ⋯ or chevron beside it). */
		const rowOf = (t: EventTarget | null) => {
			let li = (t as HTMLElement | null)?.closest?.('li') ?? null
			while (li && li.parentElement !== ul) li = li.parentElement?.closest('li') ?? null
			const key = li?.querySelector<HTMLElement>('[data-tree-node]')?.dataset.treeNode
			return key !== undefined && at.has(key) ? key : null
		}
		// A tick later: a row focused while the page is being drawn (reveal's) can't set state then.
		// Kept when focus leaves the list (a menu, the page): Tab back and a closing menu find the row.
		const onfocusin = (e: FocusEvent) => {
			const key = rowOf(e.target)
			if (key !== null) queueMicrotask(() => (focused = key))
		}
		const onpress = (e: PointerEvent) => {
			const key = ours(e.target)?.key
			if (key === undefined) return
			pressed = key
			const done = () => {
				pressed = null
				window.removeEventListener('pointerup', done, true)
				window.removeEventListener('pointercancel', done, true)
			}
			window.addEventListener('pointerup', done, true)
			window.addEventListener('pointercancel', done, true)
		}
		ul.addEventListener('keydown', onkey)
		ul.addEventListener('focusin', onfocusin)
		ul.addEventListener('pointerdown', onpress)
		return () => {
			ul.removeEventListener('keydown', onkey)
			ul.removeEventListener('focusin', onfocusin)
			ul.removeEventListener('pointerdown', onpress)
			offFlat()
			offScroll?.()
			offBody()
			if (list === ul) list = null
		}
	}
	/** A row's height as the sidebar has it now (it follows the density and the text size). */
	function probe(el: HTMLElement) {
		const ro = new ResizeObserver(() => {
			const h = el.getBoundingClientRect().height
			if (h > 0 && Math.abs(h - rowH) > 0.01) rowH = h
		})
		ro.observe(el)
		return () => ro.disconnect()
	}

	const measureKey = createAttachmentKey()
	function propsOf(r: FlatRow<T>): TreeListRowProps {
		const props: TreeListRowProps = {
			'data-tree-node': r.key,
			level: r.depth,
			posinset: r.pos,
			setsize: r.size,
			expandable: r.expandable,
			expanded: r.expanded,
			ontoggle: (open) => onexpand(r, open),
		}
		if (measured) props[measureKey] = win.measure(r.key, rowGap)
		return props
	}
</script>

{#snippet branch(node: T, parent: string | null, pos: number, size: number, depth: number)}
	{@const key = nodeKey(node)}
	{@const open = expanded(node, key)}
	{@const has = hasChildren ? hasChildren(node) : (childrenOf(node)?.length ?? 0) > 0}
	{#snippet inside()}
		{@const kids = childrenOf(node) ?? []}
		{#each kids as kid, j (nodeKey(kid))}{@render branch(kid, key, j + 1, kids.length, depth + 1)}{/each}
	{/snippet}
	{@const r = { key, node, depth, parent, pos, size, expandable: has, expanded: open && has }}
	{@render row(r, { 'data-tree-node': key, expanded: r.expanded, ontoggle: (on) => onexpand(r, on), children: has ? inside : undefined })}
{/snippet}

<!-- Where the rows start (the window places itself by it), and a row's height as the sidebar has it. -->
<li class="parasol-tree-origin" aria-hidden="true" style:margin-block-end="{-rowGap}px" {@attach setup}><span class="parasol-tree-probe" {@attach probe}></span></li>
{#if nested}
	{#each roots as node, j (nodeKey(node))}{@render branch(node, null, j + 1, roots.length, 0)}{/each}
{:else}
	{#each drawn as p (p.key)}
		{#if 'gap' in p}
			<li class="parasol-tree-gap" aria-hidden="true" style:height="{Math.max(0, p.gap - rowGap)}px"></li>
		{:else if p.item.empty}
			<li class="parasol-tree-empty" style:--parasol-sidebar-level={p.item.depth} aria-level={p.item.depth + 1} data-testid="sidebar-empty">{empty}</li>
		{:else}
			{@render row(p.item, propsOf(p.item))}
		{/if}
	{/each}
{/if}

<style>
	/* No height of its own, and it takes back the list's gap after it, so the rows start where it is. */
	.parasol-tree-origin {
		position: relative;
		height: 0;
		overflow: hidden;
		pointer-events: none;
	}
	.parasol-tree-probe {
		position: absolute;
		inset-inline-start: 0;
		top: 0;
		width: 1px;
		height: var(--parasol-row-h);
		visibility: hidden;
	}
	.parasol-tree-gap {
		flex: none;
		pointer-events: none;
	}
	/* SidebarItem's "nothing inside" line, at its depth. */
	.parasol-tree-empty {
		height: var(--parasol-row-h);
		margin-inline-start: calc(var(--parasol-sidebar-level, 0) * var(--parasol-space-3));
		padding: 0 0.5rem;
		line-height: var(--parasol-row-h);
		color: var(--subtle-foreground);
		font-size: var(--parasol-type-body);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: default;
	}
</style>
