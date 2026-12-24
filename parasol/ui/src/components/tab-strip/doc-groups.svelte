<!--
  DocGroups: the content area as groups of document tabs that split side by side or stacked
  (VS Code's editor groups). It draws a DocLayout: each group is a DocTabs row over its open
  document, which the app renders (`children`). Place it where documents open (pages, chats,
  files), not over data views. `split={false}` keeps one group: the same API, tabs only.

  - The active group is the one with focus (or that had it last); `layout.doc` is its document, so
    an inspector beside DocGroups follows it. The others' open tabs go quiet.
  - Split: a tab’s menu (Split Right, Split Down, Move to Left Group and the like), ⌘\ (Ctrl+\), or drag a
    tab off its row: onto another group's row to move it there, onto a group's body to move it in,
    or onto an edge of one to split there (a drop zone shows the half it will take). No zone shows
    where the drop would dock a tab beside itself, and the top edge waits for a stacked split. ⌥ while
    dropping copies instead of moving. Escape cancels a drag.
  - ⌥⌘← → ↑ ↓ (Alt+Ctrl) move the open tab to the group on that side (splitting when there's none);
    ⌘1 to ⌘9 go to a group. Both while focus is in DocGroups.
  - Dividers resize (drag, or ← → / ↑ ↓ with Shift for bigger steps, Home / End); a double-click
    evens the sizes out.
  - Each group keeps `minWidth` × `minHeight`. A window too small for them all crops the groups at
    the right and bottom instead of squeezing them further (VS Code, Obsidian).
  - Closing a group's last tab closes the group; the last group's last tab calls `onempty`.
  - `canClose(docs)`: asked before tabs close (unsaved edits ask first); false keeps them.
  - `hideSingle`: no tab bar while there is one group with one tab (the document alone, as with no
    tabs at all); the bar comes with a second tab or a split. ⌘\ still splits.
  - `start` and `end`: the app's own buttons for the whole area (Back, a layout switch, an
    inspector's toggle), once: `start` before the tabs of the top-left group's bar, `end` after the
    tabs of the top-right group's. With `hideSingle` and no bar they don't show; the app draws them
    in the document instead. The tabs between them scroll, so the bar never wraps.

    const layout = new DocLayout<number>(saved)
    <DocGroups {layout} item={(id) => ({ label: chats[id].title })} onempty={newChat}>
      {#snippet children({ doc })}<Chat id={doc} />{/snippet}
    </DocGroups>
-->
<script lang="ts" generics="Doc">
	import { tick, type Snippet } from 'svelte'
	import ParasolIcon from '../../icon.svelte'
	import type { IconName } from '../../icons'
	import * as ContextMenu from '../context-menu'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { SPLIT_STEP, SPLIT_STEP_BIG } from '../../desktop/splitPane'
	import DocTabs, { type DocTab } from './doc-tabs.svelte'
	import TabPanel from './tab-panel.svelte'
	import { minSize, resizePair, type DocGroup, type DocLayout, type DocNode, type DocSplit, type SplitSide } from './doc-layout.svelte'

	type Shown = { label: string; icon?: IconName; dirty?: boolean; tip?: string }

	let {
		layout,
		item,
		children,
		empty,
		start,
		end,
		label = 'Open documents',
		variant = 'fill',
		split = true,
		minWidth = 280,
		minHeight = 160,
		onadd,
		addLabel = 'New tab',
		onempty,
		canClose,
		hideSingle = false,
		splitKey = true,
		class: cls = '',
		testid,
	}: {
		/** The groups, their splits and open documents (a DocLayout); `layout.doc` is the active group's document. */
		layout: DocLayout<Doc>
		/** How a document shows on its tab; undefined leaves its tabs out (a document still loading). */
		item: (doc: Doc) => Shown | undefined
		/** A group's open document. `active`: the group is the active one. */
		children: Snippet<[{ doc: Doc; group: DocGroup<Doc>; active: boolean }]>
		/** What the last group shows with no tabs left (until `onempty` opens something). */
		empty?: Snippet
		/** At the start of the top-left group's bar, before its tabs (the app's own bar buttons). */
		start?: Snippet<[{ group: DocGroup<Doc> }]>
		/** At the end of the top-right group's bar (the app's own bar buttons). */
		end?: Snippet<[{ group: DocGroup<Doc> }]>
		/** Each tab row's accessible name. */
		label?: string
		/** The tabs' look: 'fill', the switchers' fill, or 'joined', the open tab rising out of the bar as the page's surface. Default: 'fill'. */
		variant?: 'fill' | 'joined'
		/** False: one group, never split. */
		split?: boolean
		/** The least a group takes, in px. */
		minWidth?: number
		/** The least height a group takes, in px. Default: 160. */
		minHeight?: number
		/** + after each group's tabs: the group is made active first, so open the new document "here" or "new". */
		onadd?: () => void
		/** The + button's name and tooltip. Default: 'New tab'. */
		addLabel?: string
		/** The last tab of the last group closed. */
		onempty?: () => void
		/** No tab bar while there's one group with one tab (or none). */
		hideSingle?: boolean
		/** ⌘\ (Ctrl+\) splits the active group. False leaves the key to the app (its own Toggle Sidebar, say). Default: true. */
		splitKey?: boolean
		/** Asked before tabs close (a document with unsaved edits asks first, as VS Code's editors do); false keeps them open. */
		canClose?: (docs: Doc[]) => boolean | Promise<boolean>
		/** Classes added to the root element. */
		class?: string
		/** Test id on the root; the `start` and `end` boxes get it with `-start` and `-end` after it. */
		testid?: string
	} = $props()

	const GAP = 1
	const MOVES: [SplitSide, string][] = [
		['left', 'Move to Left Group'],
		['right', 'Move to Right Group'],
		['up', 'Move to Group Above'],
		['down', 'Move to Group Below'],
	]
	const MIN = $derived({ row: minWidth, column: minHeight })
	const many = $derived(layout.groups.length > 1)
	/** One group with one tab and `hideSingle`: no bar. */
	const bare = $derived(hideSingle && !many && layout.group.tabs.tabs.length <= 1)
	let root = $state<HTMLElement | null>(null)

	const tabsOf = (g: DocGroup<Doc>): DocTab[] =>
		g.tabs.tabs.flatMap((t) => {
			const shown = item(t.doc)
			return shown ? [{ id: t.id, pinned: t.pinned, ...shown }] : []
		})

	/** The group whose bar is at the top right: where `end` goes. */
	const corner = $derived.by(() => {
		let n: DocNode<Doc> = layout.root
		while (n.kind === 'split') n = n.dir === 'row' ? n.children[n.children.length - 1] : n.children[0]
		return n.id
	})
	/** Whether any groups are stacked (a top-and-bottom split). */
	const stacked = $derived.by(() => {
		const walk = (n: DocNode<Doc>): boolean => n.kind === 'split' && (n.dir === 'column' || n.children.some(walk))
		return walk(layout.root)
	})
	/** The group whose bar is at the top left: where `start` goes. */
	const first = $derived.by(() => {
		let n: DocNode<Doc> = layout.root
		while (n.kind === 'split') n = n.children[0]
		return n.id
	})

	async function focusOpenTab(id = layout.activeId) {
		await tick()
		root?.querySelector<HTMLElement>(`[data-dgroup="${CSS.escape(id)}"] .parasol-dtab[data-state="on"] [role="tab"]`)?.focus()
	}

	async function close(g: DocGroup<Doc>, ids: string[]) {
		if (canClose) {
			const docs = g.tabs.tabs.filter((t) => ids.includes(t.id)).map((t) => t.doc)
			if (docs.length && !(await canClose(docs))) return
			if (!layout.groupOf(g.id)) return
		}
		const last = layout.groups.length === 1
		layout.close(g.id, ids)
		if (last && !layout.group.tabs.tabs.length) onempty?.()
		else if (!layout.groupOf(g.id)) void focusOpenTab()
	}

	/** Moves group `g`'s open tab (or `tab`) to the group on `side`, splitting when there's none there. */
	function moveTo(g: DocGroup<Doc>, side: SplitSide, tab = g.tabs.active) {
		if (tab === undefined) return
		const next = layout.neighbour(g.id, side)
		if (next) layout.moveTab(tab, next.id)
		else layout.split(g.id, side, { tab })
		void focusOpenTab()
	}

	function onkeydown(event: KeyboardEvent) {
		if (!split || event.defaultPrevented) return
		const mod = event.metaKey || event.ctrlKey
		const g = layout.group
		if (splitKey && mod && !event.altKey && event.key === '\\') {
			event.preventDefault()
			layout.split(g.id, 'right')
			void focusOpenTab()
			return
		}
		if (mod && !event.altKey && /^[1-9]$/.test(event.key)) {
			const to = layout.groups[Number(event.key) - 1]
			if (!to) return
			event.preventDefault()
			layout.focus(to.id)
			void focusOpenTab()
			return
		}
		const side = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[event.key as 'ArrowLeft']
		if (side && event.altKey && event.ctrlKey && !event.shiftKey) {
			event.preventDefault()
			moveTo(g, side)
		}
	}

	// ---- dividers ----
	let resizing = $state<{ split: string; i: number; at: number; total: number; sizes: number[]; mins: number[] } | null>(null)
	const axisPos = (e: PointerEvent, dir: 'row' | 'column') => (dir === 'row' ? e.clientX : e.clientY)
	function limitsOf(s: DocSplit<Doc>, el: HTMLElement) {
		const box = el.parentElement!.getBoundingClientRect()
		const total = (s.dir === 'row' ? box.width : box.height) - GAP * (s.children.length - 1)
		return { total, mins: s.children.map((c) => minSize(c, s.dir, MIN, GAP) / Math.max(1, total)) }
	}
	function divDown(e: PointerEvent, s: DocSplit<Doc>, i: number) {
		if (e.button !== 0) return
		const el = e.currentTarget as HTMLElement
		el.setPointerCapture(e.pointerId)
		resizing = { split: s.id, i, at: axisPos(e, s.dir), sizes: s.sizes.slice(), ...limitsOf(s, el) }
	}
	function divMove(e: PointerEvent, s: DocSplit<Doc>) {
		if (!resizing || resizing.split !== s.id) return
		const delta = (axisPos(e, s.dir) - resizing.at) / resizing.total
		layout.resize(s.id, resizePair(resizing.sizes, resizing.i, delta, resizing.mins))
	}
	function divKey(e: KeyboardEvent, s: DocSplit<Doc>, i: number) {
		const back = s.dir === 'row' ? 'ArrowLeft' : 'ArrowUp'
		const fwd = s.dir === 'row' ? 'ArrowRight' : 'ArrowDown'
		const { total, mins } = limitsOf(s, e.currentTarget as HTMLElement)
		const step = (e.shiftKey ? SPLIT_STEP_BIG : SPLIT_STEP) / total
		const delta = e.key === back ? -step : e.key === fwd ? step : e.key === 'Home' ? -1 : e.key === 'End' ? 1 : 0
		if (!delta) return
		e.preventDefault()
		layout.resize(s.id, resizePair(s.sizes, i, delta, mins))
	}

	// ---- dragging a tab between groups ----
	type Zone = 'center' | SplitSide | 'tabs'
	/** How far under its own group's bar a dragged tab goes before that group offers a split, px. */
	const LIFT = 96
	let carry = $state<{ tab: string; from: string; shown: Shown; x: number; y: number; pointer: number } | null>(null)
	let target = $state<{ group: string; zone: Zone; index: number; line: number } | null>(null)

	function dragOut(g: DocGroup<Doc>, tab: string, event: PointerEvent) {
		const t = g.tabs.tabs.find((x) => x.id === tab)
		const shown = t && item(t.doc)
		if (!shown) return
		carry = { tab, from: g.id, shown, x: event.clientX, y: event.clientY, pointer: event.pointerId }
		aim(event.clientX, event.clientY)
	}

	function aim(x: number, y: number) {
		target = null
		for (const el of root?.querySelectorAll<HTMLElement>('[data-dgroup]') ?? []) {
			const box = el.getBoundingClientRect()
			if (x < box.left || x > box.right || y < box.top || y > box.bottom) continue
			const group = el.dataset.dgroup!
			const bar = el.querySelector<HTMLElement>('.parasol-dgroup-bar')?.getBoundingClientRect() ?? { top: box.top, bottom: box.top, left: box.left }
			if (y <= bar.bottom) {
				const tabs = [...el.querySelectorAll<HTMLElement>('.parasol-dtab')].map((t) => t.getBoundingClientRect())
				const index = tabs.filter((r) => r.left + r.width / 2 < x).length
				const edge = index < tabs.length ? tabs[index].left : (tabs[tabs.length - 1]?.right ?? bar.left)
				target = { group, zone: 'tabs', index, line: edge - box.left }
				return
			}
			// Under its own bar, a tab just pulled down offers nothing yet: it starts at the bar's left,
			// so the left edge would light first whichever way it's headed. A strip a little taller than
			// a tab's own pull must be crossed (IntelliJ's and Dockview's drop targets work the same way).
			if (carry && group === carry.from && y - bar.bottom < Math.min(LIFT, (box.bottom - bar.bottom) / 4)) return
			const fx = (x - box.left) / box.width
			const fy = (y - bar.bottom) / (box.bottom - bar.bottom)
			// The top edge is offered only once there's a stacked split: before that, a tab pulled down
			// from the bar would cross it first, and stacking starts at the bottom (as in most editors).
			const near = Math.min(fx, 1 - fx, stacked ? fy : Infinity, 1 - fy)
			const zone: Zone = !split || near > 0.25 ? 'center' : near === fx ? 'left' : near === 1 - fx ? 'right' : near === fy ? 'up' : 'down'
			// Over the tab's own group, the middle drops nowhere, and an edge only splits it from the
			// group's other tabs: with none left, it would dock beside itself. No preview for either.
			if (carry && group === carry.from && (zone === 'center' || (layout.groupOf(group)?.tabs.tabs.length ?? 0) < 2)) return
			target = { group, zone, index: -1, line: 0 }
			return
		}
	}

	function drop(copy: boolean) {
		const c = carry
		const t = target
		carry = null
		target = null
		if (!c || !t) return
		const doc = layout.groupOf(c.from)?.tabs.tabs.find((x) => x.id === c.tab)?.doc
		if (doc === undefined) return
		const to = layout.groupOf(t.group)
		if (!to) return
		if (t.zone === 'tabs' || t.zone === 'center') {
			const index = t.zone === 'tabs' ? t.index : undefined
			if (copy) {
				to.tabs.insert(doc, index)
				layout.focus(to.id)
			} else if (t.zone === 'tabs' || to.id !== c.from) layout.moveTab(c.tab, to.id, index)
		} else layout.split(to.id, t.zone, copy ? { doc } : { tab: c.tab })
		void focusOpenTab()
	}

	$effect(() => {
		if (!carry) return
		const pointer = carry.pointer
		const move = (e: PointerEvent) => {
			if (e.pointerId !== pointer || !carry) return
			carry.x = e.clientX
			carry.y = e.clientY
			aim(e.clientX, e.clientY)
		}
		const up = (e: PointerEvent) => e.pointerId === pointer && drop(e.altKey)
		const cancel = (e: Event) => {
			if (e instanceof KeyboardEvent && e.key !== 'Escape') return
			e.preventDefault()
			carry = null
			target = null
		}
		// A frame's page (a PDF's viewer, an embed) would take the pointer's moves and its release: none
		// gets them while a tab is carried.
		document.documentElement.toggleAttribute('data-parasol-tab-drag', true)
		window.addEventListener('pointermove', move)
		window.addEventListener('pointerup', up)
		window.addEventListener('pointercancel', cancel)
		window.addEventListener('keydown', cancel, true)
		return () => {
			document.documentElement.removeAttribute('data-parasol-tab-drag')
			window.removeEventListener('pointermove', move)
			window.removeEventListener('pointerup', up)
			window.removeEventListener('pointercancel', cancel)
			window.removeEventListener('keydown', cancel, true)
		}
	})
</script>

{#snippet node(n: DocNode<Doc>)}
	{#if n.kind === 'group'}
		<!-- Keyed: a group swapped for another (restore) renders afresh rather than reusing the old one's effects. -->
		{#key n.id}{@render group(n)}{/key}
	{:else}
		<div class="parasol-dsplit" data-dir={n.dir}>
			{#each n.children as c, i (c.id)}
				{#if i > 0}
					<!-- A focusable separator is a widget (WAI-ARIA window splitter), so it takes keys and a tab stop. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
					<div
						class="parasol-dsplit-divider"
						role="separator"
						tabindex="0"
						aria-orientation={n.dir === 'row' ? 'vertical' : 'horizontal'}
						aria-label={n.dir === 'row' ? 'Resize the groups beside it' : 'Resize the groups above and below it'}
						aria-valuemin={0}
						aria-valuemax={100}
						aria-valuenow={Math.round((n.sizes[i - 1] / (n.sizes[i - 1] + n.sizes[i])) * 100)}
						data-dragging={resizing?.split === n.id && resizing.i === i - 1 ? '' : undefined}
						{@attach shellTooltip('Drag to resize, double-click to even them out')}
						onpointerdown={(e) => divDown(e, n, i - 1)}
						onpointermove={(e) => divMove(e, n)}
						onpointerup={() => (resizing = null)}
						onpointercancel={() => (resizing = null)}
						ondblclick={() => layout.even(n.id)}
						onkeydown={(e) => divKey(e, n, i - 1)}
					></div>
				{/if}
				<div
					class="parasol-dsplit-cell"
					style:flex="{n.sizes[i]} 1 0px"
					style:min-width={n.dir === 'row' ? `${minSize(c, 'row', MIN, GAP)}px` : null}
					style:min-height={n.dir === 'column' ? `${minSize(c, 'column', MIN, GAP)}px` : null}
				>
					{@render node(c)}
				</div>
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet group(g: DocGroup<Doc>)}
	{@const active = g.id === layout.activeId}
	{@const doc = g.tabs.doc}
	{@const aimed = target?.group === g.id ? target : null}
	<section
		class="parasol-dgroup"
		data-dgroup={g.id}
		data-active={active || undefined}
		aria-label={many ? `Group ${layout.groups.findIndex((x) => x.id === g.id) + 1}` : undefined}
		onfocusin={() => layout.activeId !== g.id && layout.focus(g.id)}
		onpointerdowncapture={() => layout.activeId !== g.id && layout.focus(g.id)}
	>
		{#if !bare}<div class="parasol-dgroup-bar">
			{#if start && g.id === first}<div class="parasol-dgroup-start" data-testid="{testid ?? 'doc-groups'}-start">{@render start({ group: g })}</div>{/if}
			<DocTabs
				id={g.id}
				items={tabsOf(g)}
				value={g.tabs.active ?? ''}
				{label}
				{variant}
				quiet={many && !active}
				onchange={(id) => {
					g.tabs.select(id)
					layout.focus(g.id)
				}}
				onclose={(ids) => close(g, ids)}
				onmove={g.tabs.move}
				onpin={g.tabs.pin}
				onadd={onadd &&
					(() => {
						layout.focus(g.id)
						onadd()
					})}
				{addLabel}
				ondragout={split ? (tab, e) => dragOut(g, tab, e) : undefined}
				menu={split ? tabMenu : undefined}
				testid="{testid ?? 'doc-groups'}-tabs"
			/>
			{#snippet tabMenu(t: DocTab)}
				<ContextMenu.Item onSelect={() => layout.split(g.id, 'right', { doc: g.tabs.tabs.find((x) => x.id === t.id)?.doc })}>
					<ParasolIcon name="lucide:columns-2" />Split Right
				</ContextMenu.Item>
				<ContextMenu.Item onSelect={() => layout.split(g.id, 'down', { doc: g.tabs.tabs.find((x) => x.id === t.id)?.doc })}>
					<ParasolIcon name="lucide:rows-2" />Split Down
				</ContextMenu.Item>
				{#each MOVES as [side, text] (side)}
					{#if layout.neighbour(g.id, side)}
						<ContextMenu.Item onSelect={() => moveTo(g, side, t.id)}>{text}</ContextMenu.Item>
					{/if}
				{/each}
			{/snippet}
			{#if end && g.id === corner}<div class="parasol-dgroup-end" data-testid="{testid ?? 'doc-groups'}-end">{@render end({ group: g })}</div>{/if}
			{#if aimed?.zone === 'tabs'}<span class="parasol-dgroup-line" style:left="{aimed.line}px" aria-hidden="true"></span>{/if}
		</div>{/if}
		<!-- Aimed at an edge, the document makes room: the preview takes the half the new group will. -->
		<div class="parasol-dgroup-stage" data-zone={aimed && aimed.zone !== 'tabs' ? aimed.zone : undefined}>
			{#snippet shown()}
				{#if doc !== undefined}
					{@render children({ doc, group: g, active })}
				{:else if empty}
					{@render empty()}
				{/if}
			{/snippet}
			<!-- With no bar there are no tabs to label a tab panel: the document is the group's content. -->
			{#if bare}<div class="parasol-dgroup-body">{@render shown()}</div>{:else}<TabPanel tabs={g.id} value={g.tabs.active ?? ''} focusable={false} class="parasol-dgroup-body">{@render shown()}</TabPanel>{/if}
			{#if aimed && aimed.zone !== 'tabs'}<span class="parasol-dgroup-zone" aria-hidden="true"></span>{/if}
		</div>
	</section>
{/snippet}

<div
	bind:this={root}
	class="parasol-dgroups {cls}"
	data-variant={variant}
	data-carrying={carry ? '' : undefined}
	data-resizing={resizing ? '' : undefined}
	data-testid={testid}
	role="presentation"
	{onkeydown}
>
	<div
		class="parasol-dgroups-tree"
		style:min-width="{minSize(layout.root, 'row', MIN, GAP)}px"
		style:min-height="{minSize(layout.root, 'column', MIN, GAP)}px"
	>
		<!-- Keyed by the root's id: a lone group split in place is a new root, drawn afresh, never the old group's branch handed the split. -->
		{#each [layout.root] as r (r.id)}{@render node(r)}{/each}
	</div>
</div>
{#if carry}
	<div class="parasol-dgroups-ghost" style:left="{carry.x + 12}px" style:top="{carry.y + 12}px" aria-hidden="true">
		{#if carry.shown.icon}<ParasolIcon name={carry.shown.icon} class="parasol-dgroups-ghost-icon" />{/if}
		<span>{carry.shown.label}</span>
	</div>
{/if}

<style>
	/* The groups crop at the right and bottom once the window is smaller than their minimums. A crop,
	   not a scroller (clip): a pane held still while the groups slide (the sidebar opening, playFlip
	   `hold`) can show past it for the motion's length (overflow-clip-margin). */
	.parasol-dgroups {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
		overflow: clip;
	}
	.parasol-dgroups[data-carrying] {
		cursor: grabbing;
		user-select: none;
	}
	.parasol-dgroups[data-resizing] {
		user-select: none;
	}
	.parasol-dgroups-tree {
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	.parasol-dsplit {
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	.parasol-dsplit[data-dir='column'] {
		flex-direction: column;
	}
	.parasol-dsplit-cell {
		display: flex;
		min-width: 0;
		min-height: 0;
	}

	/* SplitPane's divider: an 8px grab zone drawn as the 1px line, the resize-handle grey on hover and drag, the focus colour on keyboard focus. */
	.parasol-dsplit-divider {
		position: relative;
		flex: none;
		width: 1px;
		background: var(--border-subtle);
		cursor: col-resize;
		touch-action: none;
		outline: none;
		z-index: 2;
		&::before {
			content: '';
			position: absolute;
			inset-block: 0;
			inset-inline: -3px -4px;
		}
		&::after {
			content: '';
			position: absolute;
			inset: 0 -1px;
			background: var(--parasol-resize-handle);
			opacity: 0;
			transition: opacity var(--parasol-duration-fast) var(--parasol-ease-standard);
		}
		&:focus-visible::after {
			background: var(--parasol-focus-ring-color);
		}
		&:hover::after,
		&:focus-visible::after,
		&[data-dragging]::after {
			opacity: 1;
		}
	}
	[data-dir='column'] > .parasol-dsplit-divider {
		width: auto;
		height: 1px;
		cursor: row-resize;
		&::before {
			inset-inline: 0;
			inset-block: -3px -4px;
		}
		&::after {
			inset: -1px 0;
		}
	}

	.parasol-dgroup {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
		background: var(--background);
	}
	/* PageHeader's height (rule 90), the tabs filling it. */
	.parasol-dgroup-bar {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex-shrink: 0;
		height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding: 0 var(--parasol-space-2);
		border-bottom: 1px solid var(--border);
	}
	/* Joined: the bar is the sidebar's surface and the open tab the group's own, with no line between them. */
	[data-variant='joined'] .parasol-dgroup-bar {
		--parasol-doc-tabs-bar: var(--sidebar);
		--parasol-doc-tab-surface: var(--background);
		background: var(--parasol-doc-tabs-bar);
		border-bottom: 0;
	}
	.parasol-dgroup-start,
	.parasol-dgroup-end {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex-shrink: 0;
	}
	.parasol-dgroup-end {
		margin-left: auto;
	}
	:global(html[data-parasol-tab-drag] :is(iframe, embed, object)) {
		pointer-events: none;
	}
	:global(.parasol-dgroup-body) {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}

	/* Where a dragged tab lands: a line between two tabs, or the part of a group it will take. */
	.parasol-dgroup-line {
		position: absolute;
		top: var(--parasol-space-2);
		bottom: var(--parasol-space-2);
		width: 2px;
		margin-left: -1px;
		border-radius: 1px;
		background: var(--ring);
		pointer-events: none;
	}
	.parasol-dgroup-stage {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	.parasol-dgroup-stage[data-zone='up'],
	.parasol-dgroup-stage[data-zone='down'] {
		flex-direction: column;
	}
	.parasol-dgroup-stage[data-zone] > :global(.parasol-dgroup-body) {
		overflow: hidden;
	}
	/* An edge: a real half, the document squeezed into the other one (as the split will be). */
	.parasol-dgroup-zone {
		flex: 0 0 50%;
		min-width: 0;
		min-height: 0;
		margin: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		background: color-mix(in oklab, var(--ring) 16%, transparent);
		pointer-events: none;
	}
	.parasol-dgroup-stage[data-zone='left'] > .parasol-dgroup-zone,
	.parasol-dgroup-stage[data-zone='up'] > .parasol-dgroup-zone {
		order: -1;
	}
	/* The middle: the tab joins this group, so the preview lies over all of it. */
	.parasol-dgroup-stage[data-zone='center'] > .parasol-dgroup-zone {
		position: absolute;
		inset: 0;
		z-index: 3;
	}
	/* The tab being carried, under the pointer. */
	.parasol-dgroups-ghost {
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
	.parasol-dgroups-ghost :global(.parasol-dgroups-ghost-icon) {
		width: var(--parasol-icon-sm);
		height: var(--parasol-icon-sm);
		flex-shrink: 0;
		color: var(--muted-foreground);
	}
</style>
