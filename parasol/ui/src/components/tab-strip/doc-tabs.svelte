<!--
  Document tabs: the open documents across the top of an editor or work area.
  Design gallery: design/tabs-gallery, Document tabs 3 · Fill, even (2026-11-22).

  - `variant`: "fill" (default) is the switchers' fill in the bar; "joined" makes the open tab the
    page's own surface rising out of the bar (Chrome, Safari): give the bar a surface of its own
    (`--parasol-doc-tabs-bar`, the sidebar's `--sidebar` by default) and the page below `--parasol-doc-tab-surface`.
  - Tabs share the row's width and shrink, never past three letters of the name (no "…": the name fades), before the row scrolls sideways, with a fade
    on each side that has more and the open tab kept in view (rule 20). Pinned tabs come first,
    icon only, with no ×.
  - × on the open tab and under the pointer; an edited tab (`dirty`) shows a dot in its place.
    Middle-click closes. Right-click (or ⇧F10) has Close Tab, Close Other Tabs, Close Tabs to the Right, Pin.
  - `onadd` draws + right after the last tab.
  - Drag a tab to move it (`onmove`), within its group (pinned or not): the tabs stay put while a
    line shows where it lands, and it moves on release. With `ondragout`, a tab
    dragged off the row is handed over (DocGroups moves it to another group or splits).
  - `menu` adds items to a tab's right-click menu; `quiet` dims the open tab (an inactive group: a lighter fill and muted ink).

  Keys (WAI-ARIA tabs, manual activation, so arrowing never loads a document): one Tab stop; ← →
  Home End move focus, Enter or Space opens; Delete closes; ⌥⇧← ⌥⇧→ move the tab. Closing the open
  tab opens its right neighbour, else its left (afterClose). Pair it with TabPanel (same `id`).
-->
<script lang="ts" module>
	import type { IconName } from '../../icons'

	export type DocTab<Id extends string = string> = {
		id: Id
		label: string
		icon?: IconName
		/** Kept first, icon only, with no ×. */
		pinned?: boolean
		/** Unsaved changes: a dot in the ×'s place until pointed at. */
		dirty?: boolean
		/** The tooltip; the label is the default (a pinned tab's only name on screen). */
		tip?: string
	}
</script>

<script lang="ts" generics="Id extends string">
	import { tick, type Snippet } from 'svelte'
	import ParasolIcon from '../../icon.svelte'
	import * as ContextMenu from '../context-menu'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { flourishOn } from '../../flourish/flag.svelte'
	import { slidePill, type PillKind } from '../toggle-group/slide'
	import { afterClose, dropIndex, moveBounds, moveBy, stepTab } from './tabs-logic'
	import { fadeMask, revealItem, scrollEdges, wheelSideways } from './strip-scroll'
	import { tabIds } from './ids'

	let {
		items,
		value = $bindable(),
		label,
		variant = 'fill',
		onchange,
		onclose,
		onmove,
		onpin,
		onadd,
		addLabel = 'New tab',
		menu,
		ondragout,
		quiet = false,
		id: idProp,
		class: cls = '',
		testid,
	}: {
		/** The open documents' tabs, in order. */
		items: DocTab<Id>[]
		/** The open tab's id. Bindable. */
		value: Id
		/** The row's accessible name ("Open documents"). */
		label: string
		/** 'fill' puts the open tab on the switchers' fill; 'joined' makes it the page's own surface rising out of the bar. Default: 'fill'. */
		variant?: 'fill' | 'joined'
		/** Called after `value` changes, with the new value. */
		onchange?: (id: Id) => void
		/** Close these tabs. The row has already opened the next one when the open tab was among them. */
		onclose?: (ids: Id[]) => void
		/** Move a tab to `index` (in `items`). */
		onmove?: (id: Id, index: number) => void
		/** Pin or unpin a tab (the menu's Pin / Unpin). */
		onpin?: (id: Id, pinned: boolean) => void
		/** Draws + after the last tab. */
		onadd?: () => void
		/** The + button's name and tooltip. Default: 'New tab'. */
		addLabel?: string
		/** More items for a tab's right-click menu, after the row's own (DocGroups’ Split Right). */
		menu?: Snippet<[DocTab<Id>]>
		/**
		 * A dragged tab left the row (past its ends, or up or down off it): the row lets go and
		 * hands the drag over (DocGroups carries it to another group or an edge). Without it, a
		 * drag stays in the row.
		 */
		ondragout?: (id: Id, event: PointerEvent) => void
		/** In a group that isn't the active one: the open tab keeps its place but not its full face. */
		quiet?: boolean
		/** Ties the tabs to their TabPanels: pass the same `id` to each TabPanel. */
		id?: string
		/** Classes added to the row. */
		class?: string
		/** Test id on the row. */
		testid?: string
	} = $props()

	const uid = $props.id()
	const ids = $derived(tabIds(idProp ?? uid))
	const PILL: PillKind = { item: ':scope > .parasol-dtab', on: '[data-state="on"]', slot: 'doc-tabs-pill', shadow: 'box' }
	const indexOf = (tid: Id | undefined) => items.findIndex((t) => t.id === tid)

	let list = $state<HTMLElement | null>(null)
	const tabEl = (tid: Id) => list?.querySelector<HTMLElement>(`.parasol-dtab[data-id="${CSS.escape(tid)}"]`) ?? null

	/** The tab holding the row's one Tab stop: the open one, until the arrows move it. */
	let focusId = $state<Id | undefined>()
	const stop = $derived(focusId !== undefined && indexOf(focusId) >= 0 ? focusId : value)

	// ---- the sliding fill (fill variant) ----
	$effect(() => {
		if (!list || variant !== 'fill') return
		return slidePill(list, PILL, { pill: flourishOn('sliding-tabs') })
	})

	// ---- scroll: the open tab in view, fades at the sides with more ----
	let edges = $state({ start: false, end: false })
	let firstReveal = true
	$effect(() => {
		const v = value
		void items.length
		if (!list) return
		const el = tabEl(v)
		if (el) revealItem(list, el, !firstReveal)
		firstReveal = false
		edges = scrollEdges(list)
	})
	$effect(() => {
		if (!list) return
		const el = list
		const ro = new ResizeObserver(() => {
			edges = scrollEdges(el)
			const on = el.querySelector<HTMLElement>('.parasol-dtab[data-state="on"]')
			if (on) revealItem(el, on, false)
		})
		ro.observe(el)
		return () => ro.disconnect()
	})

	// ---- open, close, move ----
	function open(tid: Id) {
		focusId = undefined
		if (tid === value) return
		value = tid
		onchange?.(tid)
	}

	async function focusTab(tid: Id | undefined) {
		await tick()
		if (tid !== undefined) tabEl(tid)?.querySelector<HTMLElement>('[role="tab"]')?.focus()
	}

	function close(closing: Id[]) {
		if (!closing.length || !onclose) return
		const hadFocus = !!list?.contains(document.activeElement)
		const next = afterClose(
			items.map((t) => t.id),
			closing,
			value,
		)
		if (next !== undefined && next !== value) open(next)
		onclose(closing)
		if (hadFocus) void focusTab(next)
	}

	function move(tid: Id, to: number) {
		const from = indexOf(tid)
		if (!onmove || from < 0 || to === from) return
		onmove(tid, to)
		void focusTab(tid)
	}

	function onkeydown(event: KeyboardEvent) {
		const tid = (event.target as HTMLElement).closest<HTMLElement>('.parasol-dtab')?.dataset.id as Id | undefined
		const from = indexOf(tid)
		if (from < 0) return
		if (event.altKey && event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
			event.preventDefault()
			move(
				items[from].id,
				moveBy(
					items.map((t) => !!t.pinned),
					from,
					event.key === 'ArrowRight' ? 1 : -1,
				),
			)
			return
		}
		if (event.altKey || event.metaKey || event.ctrlKey) return
		if (event.key === 'Delete' || event.key === 'Backspace') {
			event.preventDefault()
			close([items[from].id])
			return
		}
		const to = stepTab(
			items.map(() => true),
			from,
			event.key,
		)
		if (to < 0) return
		event.preventDefault()
		focusId = items[to].id
		void focusTab(items[to].id)
	}

	// ---- drag to move ----
	const SLOP = 4
	/** How far off the row a dragged tab goes before it's handed over (ondragout). */
	const OUT = 24
	let press: {
		id: Id
		x: number
		y: number
		pointer: number
		from: number
		centres: number[]
		edges: [number, number][]
		bounds: [number, number]
	} | null = null
	/** A drag in the row: the tabs stay put, a line shows where it lands, and the tab rides under the pointer. */
	let drag = $state<{ id: Id; from: number; to: number; x: number; y: number } | null>(null)
	let swallowClick = false
	const dragged = $derived(drag && items.find((t) => t.id === drag!.id))
	/** The drop line's x in the row: after the tab it lands past, or before the one it lands ahead of. */
	const dropLine = $derived.by(() => {
		if (!drag || !press || drag.to === drag.from) return undefined
		const [left, right] = press.edges[drag.to]
		return drag.to > drag.from ? right + 1 : left - 1
	})

	let pressScroll = 0
	function onpointerdown(event: PointerEvent, tid: Id) {
		if (event.button !== 0 || (!onmove && !ondragout) || (event.target as HTMLElement).closest('.parasol-dtab-close')) return
		const from = indexOf(tid)
		const tabs = [...(list?.querySelectorAll<HTMLElement>(':scope > .parasol-dtab') ?? [])]
		pressScroll = list?.scrollLeft ?? 0
		press = {
			id: tid,
			x: event.clientX,
			y: event.clientY,
			pointer: event.pointerId,
			from,
			centres: tabs.map((t) => t.offsetLeft + t.offsetWidth / 2),
			edges: tabs.map((t) => [t.offsetLeft, t.offsetLeft + t.offsetWidth]),
			bounds: moveBounds(
				items.map((t) => !!t.pinned),
				from,
			),
		}
	}
	function onpointermove(event: PointerEvent) {
		if (!press || event.pointerId !== press.pointer) return
		const dx = event.clientX - press.x
		if (!drag) {
			if (Math.hypot(dx, event.clientY - press.y) < SLOP) return
			;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
			drag = { id: press.id, from: press.from, to: press.from, x: 0, y: 0 }
		}
		drag.x = event.clientX
		drag.y = event.clientY
		drag.to = dropIndex(press.centres, press.from, dx + (list?.scrollLeft ?? 0) - pressScroll, press.bounds)
		const box = list?.getBoundingClientRect()
		if (ondragout && box) {
			const out = event.clientY < box.top - OUT || event.clientY > box.bottom + OUT || event.clientX < box.left - OUT || event.clientX > box.right + OUT
			if (out) {
				const tid = press.id
				;(event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId)
				press = null
				drag = null
				swallowClick = true
				setTimeout(() => (swallowClick = false))
				ondragout(tid, event)
			}
		}
	}
	function onpointerup(event: PointerEvent) {
		if (!press || event.pointerId !== press.pointer) return
		const done = drag
		press = null
		drag = null
		if (done) {
			swallowClick = true
			setTimeout(() => (swallowClick = false))
			move(done.id, done.to)
		}
	}
	// ---- the menu ----
	let menuFor = $state<Id | undefined>()
	const menuTab = $derived(items.find((t) => t.id === menuFor))
	const menuIndex = $derived(indexOf(menuFor))
</script>

<div class="parasol-dtabs {cls}" data-variant={variant} data-quiet={quiet || undefined} data-testid={testid}>
	<ContextMenu.Root bind:value={() => menuFor, (v) => (menuFor = v as Id | undefined)}>
		<!-- svelte-ignore a11y_interactive_supports_focus -->
		<div
			bind:this={list}
			class="parasol-dtabs-list"
			class:dragging={!!drag}
			role="tablist"
			aria-label={label}
			aria-orientation="horizontal"
			tabindex="-1"
			style:mask-image={fadeMask(edges)}
			style:-webkit-mask-image={fadeMask(edges)}
			onscroll={() => list && (edges = scrollEdges(list))}
			onwheel={(e) => list && wheelSideways(e, list)}
			{onkeydown}
		>
			{#each items as t (t.id)}
				{@const on = t.id === value}
				<ContextMenu.Trigger value={t.id}>
					{#snippet child({ props })}
						<span
							{...props}
							class="parasol-dtab"
							class:pinned={t.pinned}
							class:lifted={drag?.id === t.id}
							data-id={t.id}
							data-state={on ? 'on' : 'off'}
							data-dirty={t.dirty ? '' : undefined}
							role="presentation"
							onpointerdown={(e) => {
								props.onpointerdown(e)
								onpointerdown(e, t.id)
							}}
							onpointermove={(e) => {
								props.onpointermove(e)
								onpointermove(e)
							}}
							onpointerup={(e) => {
								props.onpointerup()
								onpointerup(e)
							}}
							onpointercancel={(e) => {
								props.onpointercancel()
								onpointerup(e)
							}}
						>
							<button
								type="button"
								role="tab"
								id={ids.tab(t.id)}
								aria-selected={on}
								aria-controls={on ? ids.panel(t.id) : undefined}
								aria-label={t.pinned ? t.label : undefined}
								aria-describedby={t.dirty ? `${ids.tab(t.id)}-edited` : undefined}
								aria-keyshortcuts={onclose && !t.pinned ? 'Delete' : undefined}
								tabindex={t.id === stop ? 0 : -1}
								data-testid="doc-tab-{t.id}"
								{@attach shellTooltip(t.tip ?? t.label)}
								onclick={() => {
									if (!swallowClick) open(t.id)
								}}
								onauxclick={(e) => {
									if (e.button === 1 && onclose) {
										e.preventDefault()
										close([t.id])
									}
								}}
							>
								{#if t.icon}<ParasolIcon name={t.icon} class="parasol-dtab-icon" />{/if}
								{#if !t.pinned}<span class="parasol-dtab-label">{t.label}</span>{/if}
							</button>
							{#if t.dirty}<span id="{ids.tab(t.id)}-edited" hidden>Edited</span>{/if}
							<!-- The × is for the pointer only (aria-hidden): a tablist may hold only tabs, so keys close with Delete, named on the tab by aria-keyshortcuts. -->
							{#if !t.pinned && onclose}
								<button
									type="button"
									class="parasol-dtab-close"
									tabindex="-1"
									aria-hidden="true"
									data-testid="doc-tab-close-{t.id}"
									{@attach shellTooltip({ text: t.dirty ? `Close ${t.label} (edited)` : `Close ${t.label}`, keys: 'Delete' })}
									onclick={() => close([t.id])}
								>
									<ParasolIcon name="lucide:x" class="parasol-dtab-x" />
									{#if t.dirty}<span class="parasol-dtab-dot"></span>{/if}
								</button>
							{/if}
						</span>
					{/snippet}
				</ContextMenu.Trigger>
			{/each}
			{#if dropLine !== undefined}<span class="parasol-dtabs-line" style:left="{dropLine}px" aria-hidden="true"></span>{/if}
		</div>
		{#if drag && dragged}
			<div class="parasol-dtabs-ghost" style:left="{drag.x + 12}px" style:top="{drag.y + 12}px" aria-hidden="true">
				{#if dragged.icon}<ParasolIcon name={dragged.icon} class="parasol-dtab-icon" />{/if}
				<span>{dragged.label}</span>
			</div>
		{/if}
		<ContextMenu.Content class="min-w-52" data-testid="doc-tabs-menu">
			{#if menuTab}
				{#if onclose}
					<ContextMenu.Item onSelect={() => close([menuTab.id])}><ParasolIcon name="lucide:x" />Close Tab</ContextMenu.Item>
					<ContextMenu.Item disabled={items.length < 2} onSelect={() => close(items.filter((t) => t.id !== menuTab.id && !t.pinned).map((t) => t.id))}>Close Other Tabs</ContextMenu.Item>
					<ContextMenu.Item disabled={menuIndex >= items.length - 1} onSelect={() => close(items.slice(menuIndex + 1).filter((t) => !t.pinned).map((t) => t.id))}>Close Tabs to the Right</ContextMenu.Item>
				{/if}
				{#if onpin}
					{#if onclose}<ContextMenu.Separator />{/if}
					<ContextMenu.Item onSelect={() => onpin(menuTab.id, !menuTab.pinned)}><ParasolIcon name="lucide:pin" />{menuTab.pinned ? 'Unpin' : 'Pin'}</ContextMenu.Item>
				{/if}
				{#if menu}
					{#if onclose || onpin}<ContextMenu.Separator />{/if}
					{@render menu(menuTab)}
				{/if}
			{/if}
		</ContextMenu.Content>
	</ContextMenu.Root>
	{#if onadd}
		<button type="button" class="parasol-dtabs-add" aria-label={addLabel} data-testid="doc-tabs-add" {@attach shellTooltip(addLabel)} onclick={onadd}>
			<ParasolIcon name="lucide:plus" />
		</button>
	{/if}
</div>

<style>
	.parasol-dtabs {
		--parasol-dtab-h: var(--parasol-bar-control-h, calc(var(--parasol-control-h-md) - var(--parasol-space-1)));
		position: relative;
		display: flex;
		align-items: center;
		gap: 2px;
		min-width: 0;
		flex: 1 1 auto;
		align-self: stretch;
	}
	.parasol-dtabs-list {
		position: relative;
		display: flex;
		align-items: center;
		gap: 2px;
		flex: 0 1 auto;
		min-width: 0;
		height: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		scrollbar-width: none;
		overscroll-behavior-x: none;
		/* focus-ok: the list is never a Tab stop (tabindex -1); each tab draws the ring. */
		outline: none;
	}
	.parasol-dtabs-list::-webkit-scrollbar {
		display: none;
	}

	/* One tab: shares the row (flex) between ~76px and 176px. */
	.parasol-dtab {
		position: relative;
		display: flex;
		align-items: center;
		/* width as well as the basis: the list sizes to its tabs' widths, not their basis. */
		flex: 0 1 11rem;
		width: 11rem;
		/* Narrowest: three letters of the name always show (never "F…"), then the row scrolls.
		   `ch` is read at the label's size, so the font size is set here. The × (open tab) or the
		   edited dot needs its room on top. */
		--parasol-dtab-pad: 0.625rem;
		--parasol-dtab-end: var(--parasol-dtab-pad);
		font-size: var(--parasol-type-label);
		min-width: calc(var(--parasol-dtab-pad) + var(--parasol-icon-sm) + 0.375rem + 3ch + var(--parasol-dtab-end));
		height: var(--parasol-dtab-h);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		transition:
			color var(--parasol-duration-fast),
			background-color var(--parasol-duration-fast),
			translate var(--parasol-spring-snappy-duration) var(--parasol-spring-snappy);
		user-select: none;
		-webkit-user-select: none;
	}
	.parasol-dtab:not(:has(:global(.parasol-dtab-icon))) {
		min-width: calc(var(--parasol-dtab-pad) + 3ch + var(--parasol-dtab-end));
	}
	/* Room for the × (or the edited dot) where it shows for good; under the pointer the name
	   gives way to it instead, so the tab never changes width. */
	.parasol-dtab[data-state='on'],
	.parasol-dtab[data-dirty] {
		--parasol-dtab-end: 1.5rem;
	}
	.parasol-dtab.pinned {
		flex: none;
		min-width: 0;
		width: var(--parasol-dtab-h);
	}
	/* The tab being dragged stays in its place, faded; it moves on release. */
	.parasol-dtab.lifted {
		opacity: 0.5;
	}
	/* Where a dragged tab lands. */
	.parasol-dtabs-line {
		position: absolute;
		top: var(--parasol-space-2);
		bottom: var(--parasol-space-2);
		width: 2px;
		margin-left: -1px;
		border-radius: 1px;
		background: var(--ring);
		pointer-events: none;
	}
	/* The dragged tab, under the pointer (DocGroups carries the same one between groups). */
	.parasol-dtabs-ghost {
		position: fixed;
		z-index: 60;
		display: flex;
		align-items: center;
		gap: 0.375rem;
		max-width: 16rem;
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-elevation-popover);
		font-size: var(--parasol-type-label);
		white-space: nowrap;
		overflow: hidden;
		pointer-events: none;
	}
	.parasol-dtabs-ghost :global(.parasol-dtab-icon) {
		width: var(--parasol-icon-sm);
		height: var(--parasol-icon-sm);
		flex-shrink: 0;
		color: var(--muted-foreground);
	}
	.dragging > :global([data-slot='doc-tabs-pill']) {
		opacity: 0 !important;
	}
	.parasol-dtab:hover,
	.parasol-dtab[data-state='on'] {
		color: var(--foreground);
	}
	.parasol-dtab > [role='tab'] {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		width: 100%;
		min-width: 0;
		height: 100%;
		padding: 0 var(--parasol-dtab-end) 0 var(--parasol-dtab-pad);
		border-radius: inherit;
		font-size: inherit;
		font-weight: 500;
		white-space: nowrap;
		color: inherit;
		cursor: pointer;
	}
	.parasol-dtab.pinned > [role='tab'] {
		justify-content: center;
		padding: 0;
	}
	/* focus-ok: the ring follows the keyboard (design rule 87): none while the pointer drives. */
	:global(:root:not([data-focus-source='pointer'])) .parasol-dtab > [role='tab']:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	/* No "…": a clipped name fades out over its last letters, so more of it shows (Notion). */
	.parasol-dtab-label {
		flex: 1;
		min-width: 0;
		/* Names start at the left; a button centres its text by default. */
		text-align: start;
		overflow: hidden;
		text-overflow: clip;
		mask-image: linear-gradient(to right, black calc(100% - 0.75rem), transparent);
	}
	.parasol-dtab:hover > [role='tab'] {
		padding-right: 1.5rem;
	}
	.parasol-dtab :global(.parasol-dtab-icon) {
		width: var(--parasol-icon-sm);
		height: var(--parasol-icon-sm);
		flex-shrink: 0;
		color: var(--muted-foreground);
	}
	.parasol-dtab[data-state='on'] :global(.parasol-dtab-icon) {
		color: var(--foreground);
	}

	/* × : on the open tab and under the pointer; an edited tab shows a dot there instead. */
	.parasol-dtab-close {
		position: absolute;
		right: 0.3125rem;
		top: 50%;
		translate: 0 -50%;
		display: inline-grid;
		place-items: center;
		width: 1rem;
		height: 1rem;
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		opacity: 0;
		cursor: pointer;
	}
	.parasol-dtab-close > :global(*) {
		grid-area: 1 / 1;
	}
	.parasol-dtab-close :global(.parasol-dtab-x) {
		width: 0.75rem;
		height: 0.75rem;
	}
	.parasol-dtab-dot {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		background: currentColor;
	}
	.parasol-dtab:hover .parasol-dtab-close,
	.parasol-dtab[data-state='on'] .parasol-dtab-close,
	.parasol-dtab[data-dirty] .parasol-dtab-close,
	.parasol-dtab-close:focus-visible {
		opacity: 1;
	}
	.parasol-dtab[data-dirty] .parasol-dtab-close :global(.parasol-dtab-x) {
		visibility: hidden;
	}
	/* focus-ok: the × is pointer-only (aria-hidden, never focused); keys close with Delete. */
	.parasol-dtab[data-dirty] .parasol-dtab-close:hover :global(.parasol-dtab-x) {
		visibility: visible;
	}
	.parasol-dtab[data-dirty] .parasol-dtab-close:hover .parasol-dtab-dot {
		visibility: hidden;
	}
	@media (hover: hover) {
		.parasol-dtab-close:hover:not(:active) {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
	}
	.parasol-dtab-close:active {
		background: var(--parasol-tint-active);
		color: var(--foreground);
	}

	/* Quiet (a group that isn't the active one, VS Code's inactive editor group): its open tab is
	   dimmed, a step lighter fill (the hover tint, under the active group's tint-active) and muted
	   ink, so the group you're in is the one whose open tab stands out. The sliding pill holds the
	   fill inline (slide.ts), so it's overridden here. The joined variant keeps its page surface. */
	[data-quiet] .parasol-dtab[data-state='on']:not(:hover),
	[data-quiet] .parasol-dtab[data-state='on']:not(:hover) :global(.parasol-dtab-icon) {
		color: var(--muted-foreground);
	}
	/* Not a tab the pill stands behind: the pill copies its tab's fill when it moves (slide.ts), and
	   must copy the full one. */
	:global(.parasol-dtabs[data-quiet][data-variant='fill'] .parasol-dtab[data-state='on']:not([data-slot='doc-tabs-pill'] ~ .parasol-dtab)) {
		background: var(--parasol-tint-hover);
	}
	[data-quiet][data-variant='fill'] :global([data-slot='doc-tabs-pill']) {
		background: var(--parasol-tint-hover) !important;
	}

	/* Fill: the switchers' look. */
	@media (hover: hover) {
		[data-variant='fill'] .parasol-dtab:hover:not([data-state='on']) {
			background: var(--parasol-tint-hover);
		}
	}
	[data-variant='fill'] .parasol-dtab[data-state='on'] {
		background: var(--parasol-tint-active);
	}
	:global([data-sliding-pill] > .parasol-dtab[data-state='on']) {
		background: transparent !important;
		box-shadow: none !important;
	}

	/* Joined: the bar is the sidebar's surface, and the open tab is the page's surface rising out of it. */
	[data-variant='joined'] {
		background: var(--parasol-doc-tabs-bar, var(--sidebar));
		align-items: flex-end;
		padding: 0 0.375rem;
	}
	[data-variant='joined'] .parasol-dtabs-list {
		align-items: flex-end;
		gap: 0;
	}
	[data-variant='joined'] .parasol-dtab {
		height: calc(var(--parasol-dtab-h) + 0.25rem);
		border-radius: var(--parasol-radius-8) var(--parasol-radius-8) 0 0;
	}
	[data-variant='joined'] .parasol-dtab[data-state='on'] {
		background: var(--parasol-doc-tab-surface, var(--background));
	}
	@media (hover: hover) {
		[data-variant='joined'] .parasol-dtab:hover:not([data-state='on']) {
			background: var(--parasol-tint-hover);
		}
	}
	/* A hairline between two tabs that are neither open nor pointed at. */
	[data-variant='joined'] .parasol-dtab:not([data-state='on']):not(:hover) + .parasol-dtab:not([data-state='on']):not(:hover)::before {
		content: '';
		position: absolute;
		left: -0.5px;
		top: 0.5rem;
		bottom: 0.5rem;
		width: 1px;
		background: var(--border);
	}
	/* Level with the tabs, which sit on the bar's bottom edge, not with the bar. */
	[data-variant='joined'] .parasol-dtabs-add {
		align-self: flex-end;
		margin-bottom: 0.125rem;
	}

	.parasol-dtabs-add {
		display: inline-grid;
		place-items: center;
		flex-shrink: 0;
		width: var(--parasol-dtab-h);
		height: var(--parasol-dtab-h);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		cursor: pointer;
	}
	.parasol-dtabs-add :global(svg) {
		width: var(--parasol-icon-sm);
		height: var(--parasol-icon-sm);
	}
	@media (hover: hover) {
		.parasol-dtabs-add:hover:not(:active) {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
	}
	.parasol-dtabs-add:active {
		background: var(--parasol-tint-active);
		color: var(--foreground);
	}
	/* focus-ok: the ring follows the keyboard (design rule 87): none while the pointer drives. */
	:global(:root:not([data-focus-source='pointer'])) .parasol-dtabs-add:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
</style>
