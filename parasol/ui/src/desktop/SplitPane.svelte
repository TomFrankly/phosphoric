<!--
  Two panes side by side with a divider to drag between them. `size` is the start pane's
  width in px (bind it to keep it); with `sized="end"` it is the end pane's (an inspector on the
  right), and the start pane takes the rest. The divider is 8px to grab around a 1px line, which takes the
  ring colour on hover and while dragging. From the keyboard it is a separator: ← → step 16px
  (Shift: 48px), Home / End go to the limits. A double-click resets to `defaultSize`.
  A drag that comes within 12px of a `snaps` width lands on it (by default the `defaultSize`).
  With `collapsible`, dragging the sized pane under half its `min` shuts it (`open` turns false):
  the divider stays at the edge, and dragging it out, a double-click or Enter opens it again at the
  width it had.
  With no `end` there's one pane and no divider, and the start pane stays mounted when one comes
  (a row opened beside a page). With `overlayBelow`, a split narrower than that lays the end pane over
  the start one, at the right, instead of squeezing it.
  Rules in splitPane.ts. Desktop only: mouse positions are screen pixels (never inside the popup's
  scaled card).

    <SplitPane bind:size min={260} max={560} label="List width">
      {#snippet start()}<List />{/snippet}
      {#snippet end()}<DetailPanel … />{/snippet}
    </SplitPane>
-->
<script lang="ts">
	import { shellTooltip } from './shellTooltip.svelte'
	import type { Snippet } from 'svelte'
	import { clampSize, dragSize, keySize, maxSize, sizedKey, type SplitLimits } from './splitPane'
	import { watchPointerEnd } from '../pointer-end'

	let {
		size = $bindable(340),
		defaultSize = 340,
		min = 240,
		max = 640,
		endMin = 320,
		sized = 'start',
		label = 'Resize panes',
		overlayBelow = 0,
		snaps,
		collapsible = false,
		open = $bindable(true),
		start,
		end,
		onresize,
	}: {
		/** The sized pane's width (px). Bindable. Default: 340. */
		size?: number
		/** What a double-click on the divider resets to. */
		defaultSize?: number
		/** The narrowest the sized pane gets (px). Default: 240. */
		min?: number
		/** The widest the sized pane gets (px). Default: 640. */
		max?: number
		/** Room the other pane (the one `size` isn't) always keeps. */
		endMin?: number
		/** Which pane `size` sets: the start one (a list), or the end one (an inspector). */
		sized?: 'start' | 'end'
		/** The divider's accessible name. */
		label?: string
		/** Narrower than this (px), the end pane lays over the start one instead of squeezing it. */
		overlayBelow?: number
		/** Widths a drag lands on when it comes near (12px). Default: `defaultSize`; `[]` for none. */
		snaps?: number[]
		/** Dragging the sized pane under half its `min` shuts it. */
		collapsible?: boolean
		/** Whether the sized pane shows (bind it to hide and show it from a button or a shortcut). */
		open?: boolean
		/** The start pane. */
		start: Snippet
		/** None: the start pane alone. */
		end?: Snippet
		/** After a drag or a key: save the size here. */
		onresize?: (size: number) => void
	} = $props()

	let total = $state(0)
	let dragging = $state(false)
	const over = $derived(!!end && total > 0 && total < overlayBelow)
	// Laid over, the start pane needs no room of its own: the end one takes all but a strip.
	const limits: SplitLimits = $derived(over ? { min: Math.min(min, total - 24), max, total, endMin: 24 } : { min, max, total, endMin })
	const width = $derived(clampSize(size, limits))
	// Shut, the sized pane takes no room; the divider stays at the edge to open it again.
	const shut = $derived(collapsible && !open && !!end)
	const shown = $derived(shut ? 0 : width)
	const snapAt = $derived(snaps ?? [defaultSize])

	let from = { x: 0, size: 0 }
	/** The width it had when the drag started, which it opens again at if the drag shuts it. */
	let opened = { size: 0 }

	function set(next: number) {
		size = next
		open = true
		onresize?.(next)
	}

	function down(event: PointerEvent) {
		if (event.button !== 0) return
		event.preventDefault()
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		from = { x: event.clientX, size: shown }
		opened = { size: width }
		dragging = true
		// The window ends it, so a release the divider never hears (let go outside the window, or
		// capture lost) can't leave the drag, and its cursor, on.
		stopWatch = watchPointerEnd(window, up)
	}
	let stopWatch: (() => void) | null = null
	$effect(() => () => stopWatch?.())
	function move(event: PointerEvent) {
		if (!dragging) return
		const next = dragSize(from.size + (event.clientX - from.x) * (sized === 'end' ? -1 : 1), limits, { snaps: snapAt, collapsible })
		open = !next.shut
		if (!next.shut) size = next.size
	}
	function up() {
		stopWatch?.()
		stopWatch = null
		if (!dragging) return
		dragging = false
		// Dragged shut: it opens again at the width it had, not the smallest one it passed.
		if (!open) size = opened.size
		onresize?.(size)
	}
	function key(event: KeyboardEvent) {
		if (event.key === 'Enter' && collapsible) {
			event.preventDefault()
			open = !open
			return
		}
		const next = keySize(sizedKey(event.key, sized), event.shiftKey, shown, limits)
		if (next === null) return
		event.preventDefault()
		set(next)
	}
</script>

<div class="parasol-split" bind:clientWidth={total} data-dragging={dragging || undefined} data-shut={shut || undefined} data-sized={sized} data-over={over || undefined} data-alone={!end || undefined} style:--parasol-split-end-w={over ? `${shown}px` : null}>
	<div class="parasol-split-pane parasol-split-start" inert={shut && sized === 'start'} style:width={sized === 'start' && end && !over ? `${shown}px` : null}>{@render start()}</div>
	{#if end}
	<!-- A focusable separator is a widget (WAI-ARIA window splitter), so it takes keys and a tab stop. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="parasol-split-divider"
		role="separator"
		tabindex="0"
		aria-orientation="vertical"
		aria-label={label}
		aria-valuemin={collapsible ? 0 : min}
		aria-valuemax={maxSize(limits)}
		aria-valuenow={shown}
		{@attach shellTooltip(collapsible ? 'Drag to resize or hide, double-click to reset' : 'Drag to resize, double-click to reset')}
		onpointerdown={down}
		onpointermove={move}
		ondblclick={() => set(clampSize(defaultSize, limits))}
		onkeydown={key}
	></div>
	<div class="parasol-split-pane parasol-split-end" inert={shut && sized === 'end'} data-parasol-pane={over ? 'raised' : undefined} style:width={sized === 'end' || over ? `${shown}px` : null}>{@render end()}</div>
	{/if}
</div>

<style>
	.parasol-split {
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
		height: 100%;
	}
	.parasol-split[data-alone] .parasol-split-start {
		flex: 1;
	}
	/* Laid over: the start pane keeps its width, and the end pane and its divider sit on it at the right. */
	.parasol-split[data-over] {
		position: relative;
	}
	.parasol-split[data-over] .parasol-split-start {
		flex: 1;
	}
	.parasol-split[data-over] .parasol-split-divider {
		position: absolute;
		top: 0;
		bottom: 0;
		right: var(--parasol-split-end-w);
	}
	.parasol-split[data-over] .parasol-split-end {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		z-index: 1;
		background: var(--parasol-raised-fill, var(--background));
		backdrop-filter: var(--parasol-raised-filter, none);
		box-shadow: var(--parasol-shadow-part-float-bar);
	}
	/* Shut: the sized pane is 0 wide and shows none of its content. */
	.parasol-split[data-shut][data-sized='start'] .parasol-split-start,
	.parasol-split[data-shut][data-sized='end'] .parasol-split-end {
		overflow: hidden;
	}
	.parasol-split[data-dragging] {
		cursor: col-resize;
		user-select: none;
	}
	.parasol-split-pane {
		display: flex;
		flex-direction: column;
		flex: none;
		min-width: 0;
		min-height: 0;
	}
	.parasol-split[data-sized='start'] .parasol-split-end,
	.parasol-split[data-sized='end'] .parasol-split-start {
		flex: 1;
	}
	/* 8px to grab, drawn as the 1px line. The grab zone leans into the end pane, 1px over the
	   start pane, so it never covers the start pane's scrollbar against the line. */
	.parasol-split-divider {
		position: relative;
		flex: none;
		width: 1px;
		background: var(--border-subtle);
		cursor: col-resize;
		touch-action: none;
		outline: none;
		z-index: 1;
		&::before {
			content: '';
			position: absolute;
			inset-block: 0;
			inset-inline: -1px -6px;
		}
		&::after {
			content: '';
			position: absolute;
			inset: 0 -1px;
			background: var(--parasol-resize-handle);
			opacity: 0;
			transition: opacity var(--parasol-duration-fast) var(--parasol-ease-standard);
		}
		&:hover::after,
		&:focus-visible::after {
			opacity: 1;
		}
		&:focus-visible::after {
			background: var(--parasol-focus-ring-color);
		}
	}
	.parasol-split[data-dragging] .parasol-split-divider::after {
		opacity: 1;
	}
</style>
