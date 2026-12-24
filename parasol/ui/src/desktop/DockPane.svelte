<!--
  A pane docked to one side of the window's main area (an inspector, a settings column, a list)
  that you can resize and hide. Put it beside the main content in a flex row; `side` says which
  side of that content it's on.

  - Drag its edge to resize; a double-click resets to `defaultSize`. From the keyboard the edge is
    a separator (the SplitPane rules, splitPane.ts): ← → step 16px (Shift: 48px), Home / End go to
    the limits, Enter hides or shows it.
  - `collapsible`: dragging under half of `min` snaps it shut, and it reopens at the width it had.
    A drag that comes within 12px of a `snaps` width lands on it (by default the `defaultSize`),
    as SplitPane's does (splitPane.ts `dragSize`).
    Bind `open` to hide and show it from a button or a shortcut.
  - Center first: it never takes the room its neighbours need. `room` is the width the rest of the
    row keeps, and the pane shrinks to its own `min` (a saved width is squeezed) before the main
    area gives up any of it.
  - `float`, for a transient pane only (an inspector or a detail pane opened from a pick, never
    navigation): when even its `min` would eat into `room`, it stops taking room and lies over the
    main area's edge instead, at its own width, with a shadow, not modal. It leaves a 48px strip of
    the main area uncovered, Escape closes it, and it docks again once the row is wide enough.
    Other panes leave a floating one out when they sum the row. The row needs `position: relative`.
  - `collapse`: it shuts while the window is too narrow for it and the main area's `room`, and
    opens again once it's wide enough. Off by default: it stays at its `min` and the main area gives
    way (a DocGroups there crops its groups).
  - Panes in one row share it (dockLayout.ts): the one opened, dragged or keyed last keeps
    its width and the others give way, the least recent first, down to their `min`; they get their
    width back when it closes. The main area keeps the largest `room` of the open panes. When even
    the others' minimums leave no room, a `float` pane floats; any other stays shut, the kit
    announces it, and `onrefuse` lets the app show a toast.
  - `id` remembers its width and whether it's open across visits (not in an `embedded` DesktopShell).
    A saved value is used only where the prop starts `undefined`: `bind:open` to a variable that
    starts `true` (or `bind:size` to a number) keeps that, never what was saved.
  - `onclosed` runs once the pane has finished shutting (its width has eased to 0), so an app can
    unmount what it drew there for the closing ease (ViewHost lets go of a closed row's page).
  - Opening, closing and resetting ease the width while the content keeps its own width, so
    nothing inside reflows. Dragging follows the pointer exactly.
    `ease={false}` opens and shuts it at once (its page went full page: nothing left to slide).
  - `fill`: the pane takes the whole row (a document going full page from a side peek). It grows
    from its edge over what's beside it, which keeps its width underneath (nothing there reflows,
    and it's still there to come back to), and shrinks back to its width when `fill` goes. The pane's
    own content follows its width while it grows. Its edge can't be dragged while it fills, and in
    the Islands look it has no seam then. The row needs `position: relative`. Reduced motion: at once.

    <div class="flex min-h-0 flex-1">
      <main class="min-w-0 flex-1">…</main>
      <DockPane id="inspector" side="end" bind:open label="Inspector width">…</DockPane>
    </div>
-->
<script lang="ts">
	import { paneEasing } from '../motion/easing.svelte'
	import { untrack, type Snippet } from 'svelte'
	import { shellTooltip } from './shellTooltip.svelte'
	import { clampSize, dragSize, keySize, maxSize, sizedKey } from './splitPane'
	import { dragLimits, type DockWant } from './dockLayout'
	import { dockKey, dockRow, dockStamp, markDockRow, type DockRow } from './dockRow.svelte'
	import { announce } from '../announce'
	import { readPersisted } from '../persisted.svelte'
	import { shellRemembers } from './shell-remember'
	import { watchPointerEnd } from '../pointer-end'
	import { escClosedLayer, watchEscLayers } from '../esc-layer'

	type Saved = { size: number; open: boolean }

	let {
		id,
		side = 'start',
		size = $bindable(),
		open = $bindable(),
		defaultSize = 320,
		min = 240,
		max = 560,
		room = 360,
		collapsible = true,
		snaps,
		label = 'Pane width',
		float = false,
		collapse = false,
		onrefuse,
		onclosed,
		fill = false,
		ease = true,
		children,
	}: {
		/** Remembers the width and open state under this name. */
		id?: string
		/** Which side of the main content the pane is on. */
		side?: 'start' | 'end'
		/** The pane's width (px). Bindable. */
		size?: number
		/** The pane is showing. Bindable: hide and show it from a button or a shortcut. */
		open?: boolean
		/** The width it starts at, and what a double-click resets to. */
		defaultSize?: number
		/** The narrowest it gets (px). Default: 240. */
		min?: number
		/** The widest it gets (px). Default: 560. */
		max?: number
		/** Width the rest of the row always keeps. */
		room?: number
		/** Dragging it under half of `min` snaps it shut. Default: true. */
		collapsible?: boolean
		/** Widths a drag lands on when it comes near (12px). Default: `defaultSize`; `[]` for none. */
		snaps?: number[]
		/** The divider's accessible name. */
		label?: string
		/** A transient pane: lies over the main area instead of squeezing it below `room`. */
		float?: boolean
		/** Shuts while the window is too narrow for it beside the main area's `room`, and opens again
		 *  once it's wide enough (unless it was shut meanwhile). Off by default: the pane stays at its
		 *  `min` and the main area gives way. */
		collapse?: boolean
		/** Opening it was refused: even with the other panes at their minimum there's no room (and it
		 *  doesn't `float`). It stays shut and the kit announces it; show the app's own toast here. */
		onrefuse?: () => void
		/** The pane has finished shutting: its width has eased to 0 (at once without an ease). Not
		 *  called when it opens again before the ease ends. */
		onclosed?: () => void
		/** Takes the whole row, over what's beside it (full page). The row needs `position: relative`. */
		fill?: boolean
		/** Opening and shutting ease the width. False: they happen at once, as when what the pane
		 *  shows has just gone somewhere else already drawn in full (its page opened as a full page
		 *  beside it): nothing is left in it to slide away, and the area beside it settles once. */
		ease?: boolean
		/** The pane's content. */
		children: Snippet
	} = $props()

	const remembers = shellRemembers()
	const key = $derived(id && remembers() ? `parasol:dock:${id}` : null)
	// What was saved wins over the defaults, once, as the pane is made.
	untrack(() => {
		const saved = key ? readPersisted<Saved>(key, { size: size ?? defaultSize, open: open ?? true }) : null
		if (size === undefined) size = saved?.size ?? defaultSize
		if (open === undefined) open = saved?.open ?? true
	})

	$effect(() => {
		if (!key) return
		const json = JSON.stringify({ size, open: open || squeezed })
		try {
			localStorage.setItem(key, json)
		} catch {
			// Remembering the layout is a convenience.
		}
	})

	let el = $state<HTMLElement | null>(null)
	let dragging = $state(false)
	/** The row's shared layout: every DockPane in the row sized together (dockLayout.ts). */
	let row = $state<DockRow | null>(null)
	const slot = dockKey()
	/** When this pane was last acted on; the most recent keeps its width while the others give way. */
	let stamp = $state(dockStamp())
	const want: DockWant = $derived({ key: slot, open: !!open, want: size ?? defaultSize, min, max, room, float, stamp })

	$effect(() => {
		const parent = el?.parentElement
		if (!parent) return
		const shared = dockRow(parent)
		shared.join(untrack(() => ({ ...want })))
		row = shared
		return () => {
			shared.leave(slot)
			row = null
		}
	})
	$effect(() => {
		const w = want
		row?.update(slot, w)
	})

	/** Where the row puts it; shut, where it would go if opened now. */
	const place = $derived(row?.layout.get(slot))
	/** Shut while floating: it stays over the main area until its width has eased to 0. In the row
	 *  again at once, it would squeeze what's beside it for as long as it takes to shut. */
	let leaving = $state(false)
	const floating = $derived((!!place?.floating && !!open) || leaving)
	const limits = $derived(row ? dragLimits(row.width, want, row.docks, row.layout) : { min, max, total: 0, endMin: room })
	const shown = $derived(place?.width ?? clampSize(size ?? defaultSize, limits))

	// Opened: it becomes the pane that keeps its width. If even the others at their minimum leave
	// no room for it (and it doesn't float), it stays shut and says so.
	let wasOpen = untrack(() => !!open)
	$effect(() => {
		const now = !!open
		if (now && !wasOpen) {
			const p = untrack(() => place)
			if (p && !p.fits && untrack(() => row?.width)) {
				open = false
				untrack(() => (onrefuse ? onrefuse() : announce(`No room to show ${label.replace(/\s*width$/i, '').toLowerCase()}`)))
				return
			}
			stamp = dockStamp()
		}
		wasOpen = now
	})
	// Opening or shutting: the width starts to ease on the next frame. Said at once, so work started
	// in the same task (a table scrolling to the row a page closed on) can wait for the ease.
	// It says how much narrower it leaves what's beside it: none while it floats or fills, as it lies over it then.
	let easeFrom = untrack(() => !!open)
	/** The width it last said it eases to; turned around mid-ease, it says the change from there. */
	let aimed = 0
	$effect.pre(() => {
		const now = !!open
		if (now !== easeFrom && ease && untrack(() => settled)) paneEasing.expect(untrack(() => widthChange(now)))
		easeFrom = now
	})
	function widthChange(opening: boolean) {
		if (place?.floating || spread || !clip) return 0
		const to = opening ? shown : 0
		const change = to - (paneEasing.change === null ? clip.getBoundingClientRect().width : aimed)
		aimed = to
		return change
	}
	// Shut as it mounts (`collapse` with no room, a row too narrow) it was never seen open: it
	// starts shut, without easing shut from its saved width and squeezing what's beside it for the
	// length of the ease (a page opening full page in a narrow window grew sideways as its right
	// pane shut). It eases from the second frame on, once what it mounted into has been laid out.
	let settled = $state(false)
	$effect(() => {
		let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => (settled = true))))
		return () => cancelAnimationFrame(frame)
	})

	// Shut: once the width has eased to 0, say so (`onclosed`). The clip's running transitions are
	// read after the change is drawn; opening again cancels them, and then it isn't closed.
	let clip = $state<HTMLElement | null>(null)
	/** The clip's running animations: none while a drag turns its transition off, known without restyling the page. */
	function clipAnimations(c: HTMLElement): Animation[] {
		if (untrack(() => dragging)) return []
		return typeof c.getAnimations === 'function' ? c.getAnimations() : []
	}
	// The body is as wide as the clip and never narrower than `held`. Opening and shutting, `held` is
	// the pane's width, so the clip uncovers it and nothing in it reflows. An open pane given a wider
	// width (a neighbor opening, its least width growing) keeps the old `held` while the clip eases
	// out, so what's in it keeps pace with its edge, and takes the new one once it's there; given a
	// narrower one it takes it at once and follows the clip in.
	let held = $state(untrack(() => shown))
	let heldOpen = untrack(() => !!open)
	$effect(() => {
		const w = shown
		const grew = w > untrack(() => held) && !!open && heldOpen && !!clip
		heldOpen = !!open
		if (!grew) return void (held = w)
		const c = clip!
		let live = true
		const done = () => live && (held = w)
		const frame = requestAnimationFrame(() => {
			const easing = clipAnimations(c)
			if (!easing.length) done()
			else Promise.all(easing.map((a) => a.finished)).then(done, done)
		})
		return () => {
			live = false
			cancelAnimationFrame(frame)
		}
	})
	let wasFloating = false
	$effect.pre(() => {
		const now = !!place?.floating && !!open
		if (open) leaving = false
		else if (wasFloating) leaving = true
		wasFloating = now
	})
	$effect(() => {
		if (!leaving || !clip) return
		const c = clip
		let live = true
		const done = () => live && (leaving = false)
		// Read once the shut width is drawn, as `onclosed` is below.
		const frame = requestAnimationFrame(() => {
			const easing = clipAnimations(c)
			if (!easing.length) done()
			else Promise.all(easing.map((a) => a.finished)).then(done, done)
		})
		return () => {
			live = false
			cancelAnimationFrame(frame)
		}
	})
	$effect(() => {
		if (open || !clip || !onclosed) return
		const c = clip
		let live = true
		const done = () => live && !untrack(() => open) && untrack(() => onclosed)?.()
		const easing = clipAnimations(c)
		if (!easing.length) queueMicrotask(done)
		else Promise.all(easing.map((a) => a.finished)).then(done, () => {})
		return () => {
			live = false
		}
	})

	// `fill`: 'grow' while the width eases out to the row's, 'full' once it has, 'shrink' while it
	// eases back. While it isn't 'off' the clip lies over the row (absolute), so the content beside
	// keeps its width under it, and the body follows the clip's width.
	let phase = $state<'off' | 'grow' | 'full' | 'shrink'>(untrack(() => (fill ? 'full' : 'off')))
	$effect(() => {
		const on = fill
		const c = clip
		const was = untrack(() => phase)
		if (on ? was === 'grow' || was === 'full' : was === 'off' || was === 'shrink') return
		phase = on ? 'grow' : 'shrink'
		if (!c) return void (phase = on ? 'full' : 'off')
		let live = true
		// Read after the change is drawn: the clip's width transition, if any (none with reduced motion).
		requestAnimationFrame(() => {
			if (!live) return
			const easing = clipAnimations(c)
			const done = () => live && untrack(() => phase) === (on ? 'grow' : 'shrink') && (phase = on ? 'full' : 'off')
			if (!easing.length) done()
			else Promise.all(easing.map((a) => a.finished)).then(done, done)
		})
		return () => {
			live = false
		}
	})
	/** The phase as drawn: `fill` is read at once, so the clip lies over the row in the same frame its width starts to ease. */
	const drawn = $derived(fill ? (phase === 'full' ? 'full' : 'grow') : phase === 'off' ? 'off' : 'shrink')
	const spread = $derived(drawn !== 'off')
	/** Open in its row, neither floating nor filling it: Islands (look.css) splits the row into cards. */
	const docked = $derived(!!open && !floating && !spread)
	$effect(() => {
		const parent = el?.parentElement
		if (parent && docked) return markDockRow(parent)
	})

	// `collapse`: shut by the window, and back when there's room again.
	let squeezed = $state(false)
	$effect(() => {
		if (!collapse || !row?.width) return
		const p = place
		if (open && p && !p.fits && !p.floating) {
			squeezed = true
			open = false
			wasOpen = false
		} else if (!open && squeezed && p?.fits) {
			squeezed = false
			open = true
		} else if (open && squeezed) squeezed = false
	})

	$effect(() => watchEscLayers(window))
	function escape(event: KeyboardEvent) {
		if (!floating || !open || event.key !== 'Escape' || event.defaultPrevented) return
		// A menu or popover of the pane's took this Esc: it closes, the pane stays.
		if (escClosedLayer(event, el)) return
		event.preventDefault()
		open = false
	}

	let from = { x: 0, size: 0 }

	function down(event: PointerEvent) {
		if (event.button !== 0) return
		event.preventDefault()
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		from = { x: event.clientX, size: open ? shown : 0 }
		stamp = dockStamp()
		dragging = true
		// The window ends it, so a release the grip never hears (let go outside the window, or
		// capture lost) can't leave the drag, its shield and its cursor, on.
		stopWatch = watchPointerEnd(window, up)
	}
	let stopWatch: (() => void) | null = null
	$effect(() => () => stopWatch?.())
	function move(event: PointerEvent) {
		if (!dragging) return
		const next = dragSize(from.size + (event.clientX - from.x) * (side === 'end' ? -1 : 1), limits, { snaps: snaps ?? [defaultSize], collapsible })
		if (next.shut) {
			open = false
			return
		}
		open = true
		size = next.size
	}
	function up() {
		stopWatch?.()
		stopWatch = null
		if (!dragging) return
		// Dragged shut: it opens again at the width it had, not the smallest one it passed.
		if (!open && from.size) size = from.size
		dragging = false
	}
	function onkey(event: KeyboardEvent) {
		if (event.key === 'Enter' && collapsible) {
			event.preventDefault()
			open = !open
			return
		}
		const next = keySize(sizedKey(event.key, side), event.shiftKey, shown, limits)
		if (next === null) return
		event.preventDefault()
		stamp = dockStamp()
		open = true
		size = next
	}
	function reset() {
		stamp = dockStamp()
		open = true
		size = clampSize(defaultSize, limits)
	}
</script>

<!-- Escape closes a floating pane from anywhere inside it (its own controls handle theirs first). -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={el} class="parasol-dock" data-parasol-dock data-parasol-pane={floating ? 'raised' : undefined} data-side={side} data-open={open || undefined} data-floating={floating || undefined} data-dragging={dragging || undefined} data-instant={!ease || !settled || undefined} data-fill={spread ? drawn : undefined} data-docked={docked || undefined} style:width={spread ? `${open ? shown : 0}px` : undefined} onkeydown={escape}>
	<div bind:this={clip} class="parasol-dock-clip" style:width={!open ? '0px' : fill ? '100%' : `${shown}px`} inert={!open} {@attach paneEasing.track}>
		<div class="parasol-dock-body" style:width="100%" style:min-width={spread ? undefined : `${held}px`} data-dock-width={spread ? undefined : shown}>{@render children()}</div>
	</div>
	<!-- A focusable separator is a widget (WAI-ARIA window splitter), so it takes keys and a tab stop. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="parasol-dock-grip"
		role="separator"
		tabindex="0"
		aria-orientation="vertical"
		aria-label={label}
		aria-valuemin={collapsible ? 0 : min}
		aria-valuemax={maxSize(limits)}
		aria-valuenow={open ? shown : 0}
		{@attach shellTooltip(collapsible ? 'Drag to resize or hide, double-click to reset' : 'Drag to resize, double-click to reset')}
		onpointerdown={down}
		onpointermove={move}
		ondblclick={reset}
		onkeydown={onkey}
	></div>
</div>
{#if dragging}
	<!-- Keeps the resize cursor, and what's under the pointer quiet, wherever the drag goes. -->
	<div class="parasol-dock-shield" aria-hidden="true"></div>
{/if}

<style>
	.parasol-dock {
		position: relative;
		display: flex;
		flex: none;
		min-height: 0;
	}
	/* A window column (rule 12's exception, like the Sidebar): the main area beside the pane has
	   to resize either way, and the body below keeps its width, so nothing inside reflows. Parts
	   that fit themselves to their width (a table's columns) wait for `paneEasing` to end. */
	.parasol-dock-clip {
		display: flex;
		flex: none;
		min-height: 0;
		overflow: hidden;
		/* layout-ok: a window column whose body keeps its final width; the panes beside it reflow. */
		transition: width var(--parasol-duration-base) var(--parasol-ease-standard);
	}
	.parasol-dock[data-dragging] .parasol-dock-clip,
	.parasol-dock[data-instant] > .parasol-dock-clip {
		transition: none;
	}
	.parasol-dock-body {
		display: flex;
		flex-direction: column;
		flex: none;
		min-height: 0;
		box-sizing: border-box;
	}
	.parasol-dock[data-side='start'] .parasol-dock-body {
		border-inline-end: 1px solid var(--border-subtle);
	}
	.parasol-dock[data-side='end'] .parasol-dock-body {
		border-inline-start: 1px solid var(--border-subtle);
	}
	.parasol-dock[data-side='end'] .parasol-dock-clip {
		justify-content: flex-start;
	}
	/* 8px to grab at the pane's edge, leaning into whichever side has no scrollbar against the
	   edge (the right side: a scroller's bar is at its right), so it never covers one; the edge
	   takes the resize-handle grey after a beat on hover (so passing over it doesn't flash), at once
	   while dragging or focused. */
	.parasol-dock-grip {
		position: absolute;
		inset-block: 0;
		width: 8px;
		cursor: col-resize;
		touch-action: none;
		outline: none;
		z-index: 2;
		&::after {
			content: '';
			position: absolute;
			inset-block: 0;
			left: 0;
			width: 2px;
			background: var(--parasol-resize-handle);
			opacity: 0;
			transition: opacity var(--parasol-duration-fast) var(--parasol-ease-standard);
		}
		/* focus-ok: the same edge shows at once on :focus-visible, just below. */
		&:hover::after {
			opacity: 1;
			transition-delay: 150ms;
		}
		&:focus-visible::after {
			opacity: 1;
			background: var(--parasol-focus-ring-color);
		}
	}
	.parasol-dock[data-side='start'] .parasol-dock-grip {
		right: -7px;
	}
	.parasol-dock[data-side='end'] .parasol-dock-grip {
		left: -1px;
	}
	/* Shut, the pane is 0 wide at the row's edge: the grip lies wholly over the main area, so it
	   never pokes past the window's edge and makes the page scroll (rule 95), and it's only the
	   inset the scrollbar leaves clear at that edge (--parasol-scrollbar-inset), so it never covers the thumb. */
	.parasol-dock:not([data-open]) .parasol-dock-grip {
		width: var(--parasol-scrollbar-inset);
	}
	.parasol-dock:not([data-open])[data-side='start'] .parasol-dock-grip {
		right: calc(-1 * var(--parasol-scrollbar-inset));
	}
	.parasol-dock:not([data-open])[data-side='end'] .parasol-dock-grip {
		left: calc(-1 * var(--parasol-scrollbar-inset));
	}
	/* Floating: out of the row's flow, over the main area's edge, casting a shadow onto it. */
	.parasol-dock[data-floating] {
		position: absolute;
		inset-block: 0;
		z-index: 3;
	}
	.parasol-dock[data-floating][data-side='start'] {
		left: 0;
	}
	.parasol-dock[data-floating][data-side='end'] {
		right: 0;
	}
	/* Floating, it's raised over the main area: look.css can make it see-through like a popover. */
	.parasol-dock[data-floating] .parasol-dock-body {
		/* One step above the main area in a dark theme (the page itself in a light one, where the
		   shadow lifts it), for the pane and everything in it that paints the page's colour. */
		--background: var(--color-parasol-raised-1);
		background: var(--parasol-raised-fill, var(--background));
		backdrop-filter: var(--parasol-raised-filter, none);
		box-shadow: var(--parasol-elevation-popover);
	}
	/* The clip lets the shadow out on the main area's side only. */
	.parasol-dock[data-floating] .parasol-dock-clip {
		clip-path: inset(0 0 0 -32px);
		overflow: visible;
	}
	.parasol-dock[data-floating][data-side='start'] .parasol-dock-clip {
		clip-path: inset(0 -32px 0 0);
	}
	.parasol-dock[data-dragging] .parasol-dock-grip::after {
		opacity: 1;
		transition-delay: 0ms;
	}
	/* Filling the row: the clip lies over it from the pane's edge (the row is the containing block),
	   so what's beside keeps its width under it; the pane's own place in the row keeps its width.
	   Child selectors: a DockPane inside the filling one (a page's own sidebar) keeps its own layout. */
	.parasol-dock[data-fill] {
		position: static;
	}
	.parasol-dock[data-fill] > .parasol-dock-clip {
		position: absolute;
		inset-block: 0;
		z-index: 3;
		/* It covers what's beside it, so it's opaque: the surface a pane paints (look.css). */
		background: var(--parasol-pane-fill, var(--background));
	}
	.parasol-dock[data-fill][data-side='end'] > .parasol-dock-clip {
		right: 0;
	}
	.parasol-dock[data-fill][data-side='start'] > .parasol-dock-clip {
		left: 0;
	}
	/* Growing or shrinking, it's a sheet over the row: its edge casts a shadow on what it covers. */
	.parasol-dock[data-fill='grow'] > .parasol-dock-clip,
	.parasol-dock[data-fill='shrink'] > .parasol-dock-clip {
		box-shadow: var(--parasol-elevation-popover);
	}
	/* Full, it is the row: no edge of its own, nothing to drag. */
	.parasol-dock[data-fill='full'] > .parasol-dock-clip > .parasol-dock-body {
		border-inline: 0;
	}
	.parasol-dock[data-fill] > .parasol-dock-grip {
		display: none;
	}
	.parasol-dock-shield {
		position: fixed;
		inset: 0;
		z-index: 1;
		cursor: col-resize;
	}
</style>
