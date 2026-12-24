<!--
  A desktop window's sidebar nav: a header, sections of items, a footer. `mode` is open
  (13rem, icons and labels), rail (3rem, icons only; each item's label is its tooltip) or hidden.
  The header's button switches between open and what `collapse` says: a rail (the default), or
  hidden. Hidden, the button moves into the main area's header: put a SidebarToggle there (or
  pass `sidebarToggle` to its PageHeader or ListHeader). It slides over from the sidebar as the
  sidebar closes, and shows the sidebar again. `toolbar` sits under the header and doesn't scroll
  (a search field); a rail hides it. `buttons` sit in the header beside its own button, in its
  look (a Search button beside a workspace switcher, as in Notion); a rail hides them, and so
  does a sidebar dragged narrow (under 11.5rem), to keep room for the title.

  Hidden, it flies out over the page while the pointer is on the window's start edge or the
  header's button (`flyout`, on by default, as in Notion and Arc), and goes again a beat after the
  pointer leaves it; its button there keeps it open. It starts under the header's Show sidebar
  button, which stays in reach and does the same. `keys` are shortcuts that hide and show it
  from anywhere in the window (`['Mod+\\']`, Notion's); none by default, so it never takes a key
  the app already uses.

  In a DesktopShell's narrow stack (its `stack`) it is the home screen: full width, always open,
  with no collapse button and no edge; the shell's `onsearch` adds a search field under the header
  (Notion's, Apple Mail's), and the page a row opens covers it.

  Open, its end edge resizes it (`resizable`, on by default): drag it, or focus it and use ← →
  (Shift: 48px), Home / End; a double-click resets to 13rem. `id` remembers the width across
  visits, and whether it is open or collapsed (not in an `embedded` DesktopShell). An app that
  keeps `mode` itself passes it, and then its value is the one that counts; to read `mode` and leave
  the remembering to `id`, bind a state that starts undefined. Inside a DockPane or SplitPane the pane sets the width, so the sidebar has no edge of its own.

    <Sidebar title="Links" bind:mode>
      <SidebarSection label="Library">
        <SidebarItem icon="lucide:layout-list" label="All videos" count={48} active />
      </SidebarSection>
    </Sidebar>
-->
<script lang="ts" module>
	/** The open sidebar's usual width (13rem), and where a double-click on its edge puts it. */
	export const SIDEBAR_WIDTH = 208
	/** An open pane docked at the main area's far end, which keeps its place while the sidebar opens and closes. */
</script>

<script lang="ts">
	import { shellTooltip } from './shellTooltip.svelte'
	import type { Snippet } from 'svelte'
	import ParasolIcon from '../icon.svelte'
	import { pointerIntent } from '../pointer-intent'
	import { watchPointerEnd } from '../pointer-end'
	import { escClosedLayer, watchEscLayers } from '../esc-layer'
	import { edgeFadeOptions, listFade, type EdgeFade } from '../list-fade'
	import { searchScrollsToTop } from '../search-scroll'
	import { tick, untrack } from 'svelte'
	import { setSidebarMode, type SidebarButton, type SidebarCollapse, type SidebarMode } from './sidebar'
	import { sidebarLink } from './sidebar-link.svelte'
	import { EASE_IN, EASE_OUT, motionEnabled, resolveEasing, tokenMs } from '../motion/flip'
	import { clampSize, keySize, maxSize, type SplitLimits } from './splitPane'
	import { bindingKeys, inField, matchesKey } from '../actions'
	import { isMacOs } from '../shortcut-keys'
	import { shellRemembers } from './shell-remember'
	import { readPersisted } from '../persisted.svelte'
	import { fixedFrameOf, toFixedFrame } from '../fixedFrame'
	import ShortcutKeys from '../ShortcutKeys.svelte'

	let {
		mode = $bindable(),
		title,
		label = 'Sidebar',
		header,
		buttons = [],
		toolbar,
		footer,
		children,
		collapsible = true,
		toggleAt = 'end',
		collapse = 'rail',
		query,
		resizable = true,
		width = $bindable(SIDEBAR_WIDTH),
		minWidth = 160,
		maxWidth = 420,
		id,
		keys = [],
		flyout = true,
		edgeFade = true,
	}: {
		/** `open` (icons and labels), `rail` (icons only) or `hidden`. Bindable. Default: what `id` remembers, else 'open'. */
		mode?: SidebarMode
		/** The app's name at the top. */
		title?: string
		/** The nav's accessible name. */
		label?: string
		/** Replaces the title (a workspace switcher, a logo). */
		header?: Snippet
		/** Icon buttons in the header, before its collapse button and in its look. Hidden in a rail. */
		buttons?: SidebarButton[]
		/** Under the header, outside the scrolling list: a search field. Hidden in a rail. */
		toolbar?: Snippet
		/** The bottom of the sidebar, under the scrolling list (a settings button, the user). */
		footer?: Snippet
		/** The nav: SidebarSections of SidebarItems, in the scrolling list. */
		children?: Snippet
		/** Show the button that collapses and expands it. */
		collapsible?: boolean
		/** Where that button sits in the header: after its `buttons` (`end`), or first, before the title (`start`, Notion's and Finder's, beside an installed app's traffic lights). */
		toggleAt?: 'start' | 'end'
		/**
		 * What the button collapses it to: a `rail` of icons, or `hidden`. Hidden, its button moves
		 * into the main area's header (SidebarToggle, or a header's `sidebarToggle`), inside a DesktopShell.
		 */
		collapse?: SidebarCollapse
		/** The toolbar search's text: the list scrolls back to the top when it changes (design rule 22). */
		query?: string
		/** Open, its end edge drags to resize it. */
		resizable?: boolean
		/** Its width while open, in px. */
		width?: number
		/** The narrowest a drag makes it (px). Default: 160. */
		minWidth?: number
		/** The widest a drag makes it (px). Default: 420. */
		maxWidth?: number
		/** Remembers the width, and whether it is open or collapsed, across visits (localStorage), unless its DesktopShell is `embedded`. */
		id?: string
		/** Shortcuts that hide and show it from anywhere in the window (`Mod+\\`, as the ActionRegistry writes them). */
		keys?: string[]
		/** Hidden, it flies out over the page while the pointer is on the window's start edge or the header's button. */
		flyout?: boolean
		/** Fade the list's clipped ends (listFade), as Slack's and Discord's rails do. On by default. `{ fade, gap }` also sets a gap between the list and its container's top and bottom (listFade). */
		edgeFade?: EdgeFade
	} = $props()

	// The width, remembered by `id`.
	const remembers = shellRemembers()
	const storeKey = $derived(id && remembers() ? `parasol-sidebar:${id}:width` : null)
	$effect.pre(() => {
		if (!storeKey) return
		try {
			const saved = Number(localStorage.getItem(storeKey))
			if (saved) width = saved
		} catch {
			// Remembering the width is a convenience.
		}
	})
	$effect(() => {
		const w = width
		if (!storeKey) return
		try {
			localStorage.setItem(storeKey, String(w))
		} catch {
			// As above.
		}
	})

	// Open or collapsed, remembered by `id` unless the app keeps `mode` itself. What it collapses to is
	// `collapse`'s, so only which of the two is kept.
	const modeKey = $derived(id && remembers() ? `parasol-sidebar:${id}:collapsed` : null)
	const ownsMode = untrack(() => mode === undefined)
	untrack(() => {
		if (!ownsMode) return
		mode = collapsible && modeKey && readPersisted<boolean>(modeKey, false) === true ? collapse : 'open'
	})
	$effect(() => {
		const collapsed = mode !== undefined && mode !== 'open'
		if (!ownsMode || !modeKey) return
		try {
			localStorage.setItem(modeKey, String(collapsed))
		} catch {
			// As above.
		}
	})

	const limits: SplitLimits = $derived({ min: minWidth, max: maxWidth, total: 0, endMin: 0 })
	let dragging = $state(false)
	let from = { x: 0, width: 0 }
	function down(event: PointerEvent) {
		if (event.button !== 0) return
		event.preventDefault()
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		from = { x: event.clientX, width }
		dragging = true
		// The window ends it, so a release the grip never hears (let go outside the window, or
		// capture lost) can't leave the drag, its shield and its cursor, on.
		stopWatch = watchPointerEnd(window, up)
	}
	let stopWatch: (() => void) | null = null
	$effect(() => () => stopWatch?.())
	function move(event: PointerEvent) {
		if (!dragging) return
		const rtl = nav ? getComputedStyle(nav).direction === 'rtl' : false
		width = clampSize(from.width + (event.clientX - from.x) * (rtl ? -1 : 1), limits)
	}
	function up() {
		stopWatch?.()
		stopWatch = null
		dragging = false
	}
	function onkey(event: KeyboardEvent) {
		const next = keySize(event.key, event.shiftKey, width, limits)
		if (next === null) return
		event.preventDefault()
		width = next
	}

	// Home in the shell's narrow stack: open whatever `mode` says, the whole width.
	const link0 = sidebarLink()
	const home = $derived(!!link0?.stack)
	$effect(() => {
		if (!link0) return
		untrack(() => link0.sidebars++)
		return () => untrack(() => link0.sidebars--)
	})
	$effect.pre(() => {
		if (link0) link0.home = title ?? ''
	})
	setSidebarMode(() => (home || !mode ? 'open' : mode))
	const rail = $derived(mode === 'rail' && !home)
	const toHide = $derived(collapse === 'hidden')
	// Rail: Collapse and Expand. Hidden: Hide and Show, as macOS says it.
	const toggleLabel = $derived(mode === 'open' ? (toHide ? 'Hide sidebar' : 'Collapse sidebar') : mode === 'hidden' ? 'Show sidebar' : 'Expand sidebar')
	const toggleKeys = $derived(keys[0] ? bindingKeys(keys[0], isMacOs()) : undefined)

	// Hidden, the shell's SidebarToggle stands in for the button and brings the sidebar back.
	const link = sidebarLink()
	let toggle = $state<HTMLButtonElement | null>(null)
	$effect(() => {
		if (!link) return
		link.mode = mode ?? 'open'
		link.flyout = flyout && toHide
		link.keys = keys
		link.peek = (on) => (on ? peekOn() : peekOff())
		link.show = (focus) => {
			mode = 'open'
			if (focus) tick().then(() => toggle?.focus())
		}
	})

	// The parasol-out: hidden, it shows over the page while the pointer is on it, the window's start
	// edge or the header's button, and goes a beat after the pointer leaves (unless it has the keyboard).
	let peek = $state(false)
	const peeking = $derived(mode === 'hidden' && peek)
	let peekTimer: ReturnType<typeof setTimeout> | undefined
	function peekOn() {
		clearTimeout(peekTimer)
		if (mode !== 'hidden' || !flyout || !toHide) return
		if (!peek) peekTop = underShowButton()
		peek = true
	}
	/** Where the flyout starts (px from the shell's top): under the header's Show sidebar button, so a press there still docks it. */
	let peekTop = $state<number | null>(null)
	function underShowButton(): number | null {
		const shell = nav?.parentElement
		if (!shell) return null
		const box = shell.getBoundingClientRect()
		// The shell's own pixels: an embedder may scale it.
		const scale = shell.offsetWidth ? box.width / shell.offsetWidth || 1 : 1
		const rtl = getComputedStyle(shell).direction === 'rtl'
		for (const button of shell.querySelectorAll<HTMLElement>('.parasol-sidebar-show-button')) {
			const r = button.getBoundingClientRect()
			const start = rtl ? box.right - r.right : r.left - box.left
			if (!r.height || button.closest('[inert]') || start > width * scale) continue
			return Math.round((r.bottom - box.top) / scale)
		}
		return null
	}
	function peekOff(delay = 300) {
		clearTimeout(peekTimer)
		peekTimer = setTimeout(() => {
			if (nav?.matches(':focus-within')) return
			peek = false
		}, delay)
	}
	$effect(() => {
		if (mode !== 'hidden') peek = false
	})
	$effect(() => () => clearTimeout(peekTimer))
	function peekFocusOut(event: FocusEvent) {
		if (peeking && !nav?.contains(event.relatedTarget as Node | null) && !nav?.matches(':hover')) peek = false
	}

	/** The shortcut, from anywhere in the window; Escape lets a parasol-out go. */
	$effect(() => watchEscLayers(window))
	function windowKey(event: KeyboardEvent) {
		if (event.defaultPrevented) return
		// A menu (a row's ⋯) took this Esc: it closes, the parasol-out stays.
		if (peeking && event.key === 'Escape' && !escClosedLayer(event, nav)) {
			event.preventDefault()
			peek = false
			return
		}
		if (!keys.some((k) => matchesKey(k, event))) return
		if (inField(event.target) && !(event.metaKey || event.ctrlKey || event.altKey)) return
		event.preventDefault()
		peek = false
		flip()
	}
	function flip(): void {
		if (mode !== 'open') {
			mode = 'open'
			return
		}
		if (toHide && link && toggle) link.from = { rect: toggle.getBoundingClientRect(), focused: document.activeElement === toggle }
		mode = collapse
	}

	// Open <-> rail, as a Mac or Windows sidebar does: the space it takes grows or shrinks over the
	// motion, so the panes beside it reflow frame by frame (a page's text rewraps, a pane at the far
	// edge stays put). The nav itself is laid out at its final width at once, so its own labels never
	// squeeze: the space is a margin on its far side, from the old width to none. Opening uncovers
	// the nav with a clip-path (the panes beside it are drawn over what isn't uncovered yet); closing
	// clips away a copy of the open nav over the rail.
	let nav = $state<HTMLElement | null>(null)
	let seen: { width: number; left: number; top: number; height: number; scroll: number; ghost: HTMLElement } | null = null
	/** Ends the last change's motion at once (before measuring for the next). */
	let stopMotion: (() => void) | null = null
	$effect.pre(() => {
		void mode
		seen = null
		stopMotion?.()
		stopMotion = null
		if (!nav || !motionEnabled() || tokenMs(nav, '--parasol-duration-fast') <= 0) return
		const r = nav.getBoundingClientRect()
		const ghost = nav.cloneNode(true) as HTMLElement
		ghost.setAttribute('aria-hidden', 'true')
		ghost.setAttribute('inert', '')
		ghost.setAttribute('data-sidebar-ghost', '')
		seen = { width: r.width, left: r.left, top: r.top, height: r.height, scroll: nav.querySelector('.parasol-sidebar-body')?.scrollTop ?? 0, ghost }
	})
	$effect(() => {
		void mode
		const before = seen
		seen = null
		if (!before || !nav) return
		const duration = tokenMs(nav, '--parasol-duration-base')
		const now = nav.getBoundingClientRect().width
		const delta = now - before.width
		if (duration <= 0 || Math.abs(delta) < 1) return
		const shown = nav
		// The frame's scale (an embedder's transform): the margin is in the nav's own pixels.
		const frame = fixedFrameOf(shown.parentElement)
		const k = frame.scale
		const easing = resolveEasing(shown, delta > 0 ? EASE_IN : EASE_OUT)
		// The nav's own corners (a card in Islands), so its moving edge is rounded as its still one is.
		const ns = getComputedStyle(shown)
		const round = `round ${[ns.borderTopLeftRadius, ns.borderTopRightRadius, ns.borderBottomRightRadius, ns.borderBottomLeftRadius].map((c) => c || '0px').join(' ')}`
		const base = parseFloat(ns.marginInlineEnd) || 0
		const motions: Animation[] = [
			// The space beside it: what it took before, to what it takes now.
			shown.animate([{ marginInlineEnd: `${base - delta / k}px` }, { marginInlineEnd: `${base}px` }], { duration, easing }),
		]
		let cleanup = () => {}
		if (delta > 0) {
			motions.push(shown.animate([{ clipPath: `inset(0 ${delta / k}px 0 0 ${round})` }, { clipPath: `inset(0 0 0 0 ${round})` }], { duration, easing }))
		} else {
			const ghost = before.ghost
			// The rect is in viewport pixels; an embedder's transform or containment moves what a fixed
			// element is placed against, so the copy goes where the nav was within that frame.
			const at = toFixedFrame(frame, { left: before.left, top: before.top })
			ghost.style.cssText = `position:fixed;z-index:50;margin:0;pointer-events:none;left:${at.left}px;top:${at.top}px;width:${before.width / k}px;height:${before.height / k}px;`
			// Before the nav, beside the main area's other siblings (look.css skips it by `data-sidebar-ghost`).
			shown.before(ghost)
			// A clone starts scrolled to the top: put it where the list was.
			const body = ghost.querySelector<HTMLElement>('.parasol-sidebar-body')
			if (body) body.scrollTop = before.scroll
			// The copy covers the rail's whole box (clipped to the space the nav still takes), so the
			// rail stays hidden under it: a sidebar with no fill of its own (Sidebar: Window, glass)
			// would show the rail's icons through the copy's labels. Transparent, not hidden: a
			// hidden button loses focus, and the collapse button keeps it.
			shown.style.opacity = '0'
			motions.push(ghost.animate([{ clipPath: `inset(0 0 0 0 ${round})` }, { clipPath: `inset(0 ${-delta / k}px 0 0 ${round})` }], { duration, easing }))
			cleanup = () => {
				ghost.remove()
				shown.style.opacity = ''
			}
		}
		let done = false
		const stop = () => {
			if (done) return
			done = true
			for (const m of motions) m.cancel()
			cleanup()
			if (stopMotion === stop) stopMotion = null
		}
		stopMotion = stop
		motions[0]!.finished.then(stop, stop)
	})
</script>

<svelte:window onkeydown={windowKey} />
<nav
	class="parasol-sidebar"
	bind:this={nav}
	data-mode={home ? 'open' : mode}
	data-home={home || undefined}
	inert={(home && link0?.pushed) || undefined}
	data-peek={peeking || undefined}
	data-dragging={dragging || undefined}
	aria-label={label}
	style:--parasol-sidebar-w="{width}px"
	style:--parasol-sidebar-peek-top={peeking && peekTop !== null ? `${peekTop}px` : undefined}
	onpointerenter={() => peeking && peekOn()}
	onpointerleave={() => peeking && peekOff()}
	onfocusout={peekFocusOut}
>
	<div class="parasol-sidebar-head" data-toggle-at={toggleAt === 'start' ? 'start' : undefined}>
		{#if collapsible && !home && toggleAt === 'start'}{@render toggleButton()}{/if}
		{#if !rail}
			<div class="parasol-sidebar-title">
				{#if header}{@render header()}{:else if title}{title}{/if}
			</div>
		{/if}
		{#if !rail}
			{#each buttons as b (b.label)}
				<button type="button" class="parasol-sidebar-button parasol-sidebar-extra" aria-label={b.label} data-testid={b.testid} disabled={b.disabled} {@attach shellTooltip({ text: b.label, keys: b.keys ? bindingKeys(b.keys, isMacOs()) : undefined })} onclick={b.onclick}>
					<ParasolIcon name={b.icon} class="size-4" />
				</button>
			{/each}
		{/if}
		{#if collapsible && !home && toggleAt === 'end'}{@render toggleButton()}{/if}
	</div>
	{#if home && link0?.search}
		{@const search = link0.search}
		<div class="parasol-sidebar-toolbar">
			<button type="button" class="parasol-sidebar-search" data-testid="stack-search" onclick={() => search.run()}>
				<ParasolIcon name="lucide:search" class="size-4" />
				<span class="parasol-sidebar-search-text">{search.label}</span>
				{#if search.keys}<span class="parasol-sidebar-search-keys"><ShortcutKeys keys={bindingKeys(search.keys, isMacOs())} /></span>{/if}
			</button>
		</div>
	{:else if toolbar && !rail}
		<div class="parasol-sidebar-toolbar">{@render toolbar()}</div>
	{/if}
	<!-- A clipped end fades out as a mask (list-fade.ts), so the window, a tone, a dither or glass
	     behind the sidebar shows through it: no fade colour to match. -->
	<div class="parasol-sidebar-body parasol-scroll-inset" {@attach pointerIntent()} {@attach searchScrollsToTop(query)} {@attach listFade(edgeFadeOptions(edgeFade))}>
		{@render children?.()}
	</div>
	{#if footer}
		<div class="parasol-sidebar-foot">{@render footer()}</div>
	{/if}
	{#if resizable && !rail && !peeking && !home}
		<!-- A focusable separator is a widget (WAI-ARIA window splitter), so it takes keys and a tab stop. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class="parasol-sidebar-grip"
			role="separator"
			tabindex="0"
			aria-orientation="vertical"
			aria-label="Sidebar width"
			aria-valuemin={minWidth}
			aria-valuemax={maxSize(limits)}
			aria-valuenow={width}
			{@attach shellTooltip('Drag to resize, double-click to reset')}
			onpointerdown={down}
			onpointermove={move}
			ondblclick={() => (width = clampSize(SIDEBAR_WIDTH, limits))}
			onkeydown={onkey}
		></div>
	{/if}
</nav>
{#snippet toggleButton()}
	<button
		type="button"
		class="parasol-sidebar-toggle"
		bind:this={toggle}
		aria-label={toggleLabel}
		{@attach shellTooltip({ text: toggleLabel, keys: toggleKeys })}
		aria-expanded={mode === 'open'}
		onclick={flip}
	>
		<ParasolIcon name="lucide:panel-left" class="size-4" />
	</button>
{/snippet}
{#if dragging}
	<!-- Keeps the resize cursor, and what's under the pointer quiet, wherever the drag goes. -->
	<div class="parasol-sidebar-shield" aria-hidden="true"></div>
{/if}

<style>
	.parasol-sidebar {
		--parasol-sidebar-pad: calc(var(--parasol-inset) / 2);
		position: relative;
		display: flex;
		flex-direction: column;
		flex: none;
		width: var(--parasol-sidebar-w, 13rem);
		/* Measured by its header's buttons (below): the sidebar's own width, not the header's, so room an
		   app keeps at the header's start (an installed app's window buttons) doesn't hide them. */
		container: parasol-sidebar / inline-size;
		min-height: 0;
		background: var(--sidebar);
		color: var(--sidebar-foreground);
		box-shadow: inset -1px 0 0 var(--border-subtle);
	}
	/* Hidden: none of it (its button is the main area's SidebarToggle). */
	.parasol-sidebar[data-mode='hidden'] {
		display: none;
	}
	.parasol-sidebar[data-mode='rail'] {
		width: 3rem;
	}
	/* The parasol-out: the hidden sidebar over the page's start edge, raised like a popover, with a
	   little room above and below so it reads as floating (Notion's, Arc's). Under the header's
	   Show sidebar button, when it's there: that button stays in reach (Notion's). */
	.parasol-sidebar[data-mode='hidden'][data-peek] {
		display: flex;
		position: absolute;
		inset-block: calc(var(--parasol-sidebar-peek-top, var(--parasol-title-bar-h, 0px)) + var(--parasol-space-2)) var(--parasol-space-2);
		inset-inline-start: 0;
		z-index: 20;
		border-start-end-radius: var(--parasol-radius-8);
		border-end-end-radius: var(--parasol-radius-8);
		background: var(--parasol-raised-fill, var(--sidebar));
		backdrop-filter: var(--parasol-raised-filter, none);
		box-shadow: var(--parasol-elevation-popover);
		overflow: hidden;
	}
	@media (prefers-reduced-motion: no-preference) {
		.parasol-sidebar[data-mode='hidden'][data-peek] {
			animation: parasol-sidebar-flyout var(--parasol-duration-base) var(--parasol-ease-out);
		}
	}
	@keyframes parasol-sidebar-flyout {
		from {
			transform: translateX(-0.75rem);
			opacity: 0;
		}
	}
	/* Panes that meet share one line (rule 106): the sidebar's edge is the line after it, unless
	   the pane it fills already draws that edge (a start DockPane's border, SplitPane's divider). */
	:global(:is(.parasol-dock[data-side='start'] .parasol-dock-body, .parasol-split-start)) > .parasol-sidebar:last-child {
		box-shadow: none;
	}
	/* The whole of a resizable pane: the pane sets the width. */
	:global(:is(.parasol-dock-body, .parasol-split-pane)) > .parasol-sidebar:only-child:not([data-mode='rail']) {
		flex: 1;
		width: auto;
	}
	/* Inside a resizable pane the pane has the edge. */
	:global(:is(.parasol-dock-body, .parasol-split-pane)) > .parasol-sidebar .parasol-sidebar-grip {
		display: none;
	}
	/* The edge: 8px to grab, over the line and the main area's side of it (the sidebar's own list
	   has its scrollbar just inside the line); the line takes the ring colour after a beat on hover, at once
	   while dragging or focused (DockPane's grip). */
	.parasol-sidebar-grip {
		position: absolute;
		inset-block: 0;
		right: -7px;
		width: 8px;
		z-index: 2;
		cursor: col-resize;
		touch-action: none;
		outline: none;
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
	.parasol-sidebar[data-dragging] .parasol-sidebar-grip::after {
		opacity: 1;
		transition-delay: 0ms;
	}
	.parasol-sidebar-shield {
		position: fixed;
		inset: 0;
		z-index: 1;
		cursor: col-resize;
	}
	.parasol-sidebar-head {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding: 0 var(--parasol-sidebar-pad) 0 calc(var(--parasol-sidebar-pad) + 0.5rem);
	}
	/* The button first: it lines up where the title would start. */
	.parasol-sidebar-head[data-toggle-at='start'] {
		padding-inline-start: var(--parasol-sidebar-pad);
	}
	.parasol-sidebar[data-mode='rail'] .parasol-sidebar-head {
		justify-content: center;
		padding: 0;
	}
	.parasol-sidebar-title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-title);
		font-weight: 600;
		color: var(--foreground-strong);
	}
	/* The collapse button, and the header's `buttons` in its look. */
	.parasol-sidebar-toggle,
	.parasol-sidebar-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: var(--parasol-control-h-md);
		height: var(--parasol-control-h-md);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		background: transparent;
		@media (hover: hover) {
			&:hover:not(:disabled) {
				background: var(--parasol-icon-hover-bg);
				color: var(--foreground);
			}
		}
		&:disabled {
			opacity: 0.5;
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
	}
	/* A narrow sidebar keeps room for the header's title (a workspace's name): its extra buttons go;
	   their commands keep their shortcuts and the command bar. */
	@container parasol-sidebar (width < 11.5rem) {
		.parasol-sidebar-extra {
			display: none;
		}
	}
	/* Home in the narrow stack: the screen's whole width, its title a screen's title (iOS's 17px). */
	.parasol-sidebar[data-home] {
		display: flex;
		width: auto;
		box-shadow: none;
		.parasol-sidebar-head {
			min-height: 2.75rem;
		}
		.parasol-sidebar-title {
			font-size: var(--parasol-type-heading);
		}
	}
	/* Home's search field: a button that looks like the field it opens (Notion's, iOS's). */
	.parasol-sidebar-search {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		height: var(--parasol-control-h-lg, 2.25rem);
		padding: 0 0.625rem;
		border-radius: var(--parasol-radius-8);
		background: var(--parasol-tint-hover);
		color: var(--subtle-foreground);
		font-size: var(--parasol-type-body);
		text-align: start;
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset);
		}
	}
	.parasol-sidebar-search-text {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* A shortcut means nothing without a keyboard. */
	@media (pointer: coarse) {
		.parasol-sidebar-search-keys {
			display: none;
		}
	}
	.parasol-sidebar-toolbar {
		flex: none;
		/* The body below adds --parasol-list-edge-block, so a search field is inset / 2 from the first row, as ListSearch's. */
		padding: 0 var(--parasol-sidebar-pad) max(0px, calc(var(--parasol-inset) / 2 - var(--parasol-list-edge-block)));
	}
	.parasol-sidebar-body {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-inset);
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		overflow-x: hidden;
		/* The same inset at both edges (design rule 35), and a list's step above the first row. No reserved gutter: with no scrollbar the right
		   inset is the left one, and a scrollbar, when the list overflows, sits outside the pad. */
		padding: var(--parasol-list-edge-block) var(--parasol-sidebar-pad) var(--parasol-inset);
	}
	/* A rail scrolls with no scrollbar: in 3rem one would squeeze the icons off centre. The edge
	   fades (list-fade.ts) show there's more, as in Slack's and Discord's rails. */
	.parasol-sidebar[data-mode='rail'] .parasol-sidebar-body {
		scrollbar-width: none;
	}
	.parasol-sidebar[data-mode='rail'] .parasol-sidebar-body::-webkit-scrollbar {
		display: none;
	}
	/* No divider above the footer: its rows are rows like the nav's, not a separate bar. */
	.parasol-sidebar-foot {
		padding: var(--parasol-sidebar-pad);
	}
	/* Footer content that isn't a row (an avatar, an account line) starts where a row's icon does:
	   the pad plus the row's own 0.5rem (design rule 35). Rows and sections already carry it. */
	.parasol-sidebar-foot > :global(li) {
		list-style: none;
	}
	.parasol-sidebar-foot > :global(:not(.parasol-sidebar-item, .parasol-sidebar-section, ul, li)) {
		padding-inline: 0.5rem;
	}
</style>
