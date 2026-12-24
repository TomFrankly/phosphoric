<!--
  A full-window app at desktop density: the sidebar, then the main area, filling its
  parent, or with `fill="window"` the whole window, whatever its parents' heights (a page's root). It puts `.parasol-desktop` on itself, so everything inside reads the desktop sizes of
  @parasolui/tokens (--parasol-control-h-*, --parasol-row-h, --parasol-inset, --parasol-gutter, --parasol-type-*), and the
  kit's buttons and menus follow (kit.css).

  Tooltips: `{@attach shellTooltip(…)}` (shellTooltip.svelte.ts), drawn by the ShellTooltipHost here;
  never a native `title` (design rule 23).

  Kit menus, dialogs, tooltips and toasts portal into a layer inside the shell
  (setShadcnPortalTarget), so they get the density and the theme too, and a look="surface"
  dialog sits on the window. Put a Toaster in `overlay`: it sits at the bottom of the window.

  With `fill="window"` the shell owns the page (rule 95): it locks the document while it's mounted,
  so the page itself never scrolls, scrolls sideways or rubber-bands (pull to refresh, swipe back);
  only panes inside it scroll. No app has to remember the root CSS.

  `titleBar`, for an app in its own window with no system title bar (Electron's
  `titleBarStyle: 'hiddenInset'`, Tauri's overlay title bar): a strip across the top that drags the
  window (`app-region: drag`; its buttons and fields still click), room at its start for the
  window's traffic lights (`trafficLights`, on by default), and, as a snippet, what sits in its
  middle (the document's name). The sidebar runs up behind it, as in Finder and Notes; with
  `titleBarOver="all"` the bar runs over every pane instead and the sidebar starts under it, as a
  browser's tab strip or Slack's and VS Code's title bars do. With `onsearch` the bar holds a search
  field in its middle (Slack, VS Code, Spotify) that runs it, `searchKeys` shown on it. The bar's
  height and the room at its ends are `--parasol-title-bar-h`, `--parasol-traffic-lights-w` and
  `--parasol-title-bar-end`, for an app whose window buttons are elsewhere (a web app's Window
  Controls Overlay). While the window doesn't have focus the bar's text and the sidebar's icons go
  grey, as macOS dims them.

  Landmarks: the main area is the page's main landmark (`role="main"`), unless what's in it
  brings its own `<main>`; the Sidebar is a `<nav>`. The first Tab stop is a "Skip to content" link,
  shown only while it has focus, that moves focus to the main landmark, so a keyboard skips the
  sidebar's rows in one key (`skipLink={false}` for an app that draws its own). It never takes a Tab
  from anything else: when a page has already parked focus inside the main area (PageShell does),
  Tab goes on from there, which is past the sidebar already. While a popup is open the layer it
  sits in is a region named "Popups", so menus and lists are inside a landmark too (axe `region`);
  with nothing open it is no landmark at all. A shell inside another adds none of these.

  `embedded`, for an app shown inside a larger page (a demo on a landing page) that has its own
  `<main>`: the main area is no landmark, there is no skip link, and the parts inside keep nothing
  in localStorage (a Sidebar's width, a DockPane's size) unless the app passes `remember`.

  `stack`, for phones (the narrow-shell gallery's E): once the shell itself is narrower than 560px
  (or the width `stack` gives), measured on the shell, not the window, so a docs example and a phone
  agree, it shows one screen at a time. The Sidebar's contents are the home screen, at full width;
  a SidebarItem pushes the main area over it, and the main area's header shows Back where a hidden
  sidebar's button goes (SidebarToggle: a PageHeader's or ListHeader's `sidebarToggle`, a view's
  toolbar). The page slides in from the end edge as home shifts 30% the other way, on the page clock
  (--parasol-duration-page on --parasol-ease-sheet), starting two frames after `pushed` so the new
  page is painted first (`data-stack` follows then; `inert` at once). Going home starts at once: the
  screen that is away stays drawn, inert, so Tab and a screen reader stay on the one you see. With
  reduced motion the screens just swap.
  `pushed` says, and sets, which screen is in front: an app's New sets it to show the new page.
  Parts inside read it with `shellStack()`. `tabBar` is a TabBar at the bottom of home (a pushed
  page covers it); `onsearch` puts a search field at the top of home that runs it (open the
  CommandPalette with `screen`). In a full-window app (`fill="window"`, not `embedded`) each push
  adds a history entry, so the browser's Back and a phone's back gesture go home too; inside a
  larger page (`embedded`) Back is the shell's own and never touches the page's history. A
  MasterDetail in the pushed page adds an entry of its own while its detail is open, so a third
  level goes back detail → list → home. A SidebarItem that opens a menu or a dialog rather than a
  page takes `push={false}`. The sidebar, main area and stack's screens pad for the safe areas
  (a notch, the home bar) when the app sets `viewport-fit=cover`.
  A full-window shell ends `--parasol-shell-bottom` above the window's foot (0 by default): a
  native shell that reports its keyboard (setKeyboardInset, @parasolui/ui/viewport) sets it to
  `var(--parasol-keyboard-inset, 0px)` so the app ends where the keyboard starts.
  `narrow` is bindable, for an app that lays out its own parts by it. Wide, nothing changes.
  `density="large"` puts the kit's Large density on the shell (bigger type, 36px rows); Large on
  the page (`data-parasol-density="large"` on `<html>`) reaches inside it too. Stacked, or in a
  phone's window, on a touch screen (`pointer: coarse`), what a finger presses is 44px at any
  density: rows, icon buttons, buttons and controls (Apple's 44pt).

    <DesktopShell stack bind:pushed embedded onsearch={() => (search = true)}>
      {#snippet sidebar()}<Sidebar title="Acme">…</Sidebar>{/snippet}
      {#snippet tabBar()}<TabBar items={tabs} bind:value={tab} />{/snippet}
      <PageHeader title="Mail" sidebarToggle />
    </DesktopShell>

  Not for the popup: these components are laid out in screen pixels and never sit inside the
  popup's scaled card (CLAUDE.md, popup scale).
-->
<script lang="ts">
	import { holdRoot } from '../root-hold'
	import type { Snippet } from 'svelte'
	import type { HTMLAttributes } from 'svelte/elements'
	import { installFocusFit } from '../focus-fit'
	import { setPopupBoundary, setShadcnPortalTarget } from '../portal'
	import ShellTooltipHost from './ShellTooltipHost.svelte'
	import { getContext, setContext, tick, untrack } from 'svelte'
	import { provideSidebarLink } from './sidebar-link.svelte'
	import { backLayer } from '../back-layer.svelte'
	import { ownsHistory } from '../back-layers'
	import { viewport } from '../viewport.svelte'
	import { provideShellEmbedded, provideShellRemember, shellEmbedded, shellRemembers } from './shell-remember'
	import { tokenMs } from '../motion/flip'
	import { framesLater } from '../motion/frames-later.svelte'
	import ParasolIcon from '../icon.svelte'
	import ShortcutKeys from '../ShortcutKeys.svelte'
	import { bindingKeys } from '../actions'
	import { isMacOs } from '../shortcut-keys'

	let {
		sidebar,
		children,
		overlay,
		fill = 'parent',
		titleBar = false,
		trafficLights = true,
		titleBarOver = 'main',
		skipLink = true,
		embedded = false,
		remember,
		stack = false,
		pushed = $bindable(false),
		narrow = $bindable(false),
		tabBar,
		onsearch,
		searchLabel = 'Search',
		searchKeys,
		history,
		density = 'desktop',
		class: className = '',
		...rest
	}: HTMLAttributes<HTMLDivElement> & {
		/** A Sidebar, at the window's start edge. */
		sidebar?: Snippet
		/** The window's content beside the sidebar: a MasterDetail, a page. */
		children?: Snippet
		/** What sits over the window: a Toaster. */
		overlay?: Snippet
		/** `parent` fills the element it's in (it needs a height); `window` is fixed to the window. */
		fill?: 'parent' | 'window'
		/** A title bar strip that drags the window: `true`, or what sits in its middle. */
		titleBar?: boolean | Snippet
		/** Room at the title bar's start for the window's own buttons (macOS's traffic lights). */
		trafficLights?: boolean
		/** `main`: the sidebar runs up behind the title bar (Finder). `all`: the bar runs over every pane, the sidebar under it (Slack, VS Code). */
		titleBarOver?: 'main' | 'all'
		/** The "Skip to content" link, the first Tab stop. Off for an app that draws its own. */
		skipLink?: boolean
		/** Inside a larger page with its own main landmark: no main role, no skip link, nothing kept in localStorage unless `remember`. */
		embedded?: boolean
		/** Let the parts inside keep their layout in localStorage under their `id` (default: true, false when `embedded`). */
		remember?: boolean
		/** On a narrow shell (under 560px, or this many px), one screen at a time: the sidebar as home, the main area pushed over it. */
		stack?: boolean | number
		/** While stacked, the main area covers home. Set it to show a page (an app's New). */
		pushed?: boolean
		/** The shell is stacking now (read only). */
		narrow?: boolean
		/** A TabBar at the bottom of the stack's home screen. Never drawn wide. */
		tabBar?: Snippet
		/** A search field at the top of the stack's home screen, and in the title bar's middle, which runs this (open the CommandPalette). */
		onsearch?: () => void
		/** The search field's placeholder. */
		searchLabel?: string
		/** The search's shortcut, shown in the field where there is a keyboard (`Mod+K`). */
		searchKeys?: string
		/** Each push adds a history entry, so the browser's Back goes home: on by default for `fill="window"` when not `embedded`. */
		history?: boolean
		/** `large`: the kit's Large density inside the shell (bigger type and rows); stacked on a touch screen, 44px targets. */
		density?: 'desktop' | 'large'
	} = $props()
	const uid = $props.id()
	const mainId = `parasol-main-${uid}`

	// The window's focus, for the title bar's dimmed look while another window is in front.
	let inactive = $state(false)
	$effect(() => {
		if (!titleBar) return
		const update = () => (inactive = !document.hasFocus())
		update()
		window.addEventListener('focus', update)
		window.addEventListener('blur', update)
		return () => {
			window.removeEventListener('focus', update)
			window.removeEventListener('blur', update)
			inactive = false
		}
	})

	// A hidden Sidebar's button shows in the main area's header (SidebarToggle) through this.
	const link = provideSidebarLink()

	// The narrow stack: the shell's own width, so a docs column and a phone agree.
	let width = $state(0)
	const below = $derived(typeof stack === 'number' ? stack : 560)
	const stacking = $derived(!!stack && width > 0 && width < below && link.sidebars > 0)
	$effect.pre(() => {
		narrow = stacking
		link.stack = stacking
	})
	$effect.pre(() => {
		link.pushed = pushed
	})
	$effect.pre(() => {
		link.search = onsearch ? { label: searchLabel, run: onsearch, keys: searchKeys } : null
	})
	link.push = () => (pushed = true)
	link.back = () => (pushed = false)
	$effect(() => {
		if (!shell || !stack) return
		const seen = new ResizeObserver(([e]) => (width = e.contentRect.width))
		seen.observe(shell)
		return () => seen.disconnect()
	})

	// The move between screens: the layers transition only while it plays, so a resize never animates.
	let moving = $state(false)
	let shown = untrack(() => pushed)
	let moveTimer: ReturnType<typeof setTimeout> | undefined
	/** What had focus on home as the page came in, to get it back on Back. */
	let homeFocus: HTMLElement | null = null
	// Before the DOM changes, so the layers have their transition when the screen changes (reading
	// the clock after would draw the new screen at once).
	let turned = $state(0)
	$effect.pre(() => {
		const now = pushed
		if (now === shown) return
		shown = now
		if (!untrack(() => stacking) || !shell) return
		const ms = tokenMs(shell, '--parasol-duration-page')
		clearTimeout(moveTimer)
		if (ms > 0) {
			moving = true
			// A push starts two frames after `pushed` (`front`): those are in the 100.
			moveTimer = setTimeout(() => (moving = false), ms + 100)
		}
		focusBefore = document.activeElement as HTMLElement | null
		untrack(() => turned++)
	})
	/** What had focus as the screens turned (the page's Back goes inert with its page). */
	let focusBefore: HTMLElement | null = null
	$effect(() => {
		if (!turned) return
		const now = untrack(() => pushed)
		if (!shell) return
		// Focus goes with the screen: into the page, and back to the row that opened it.
		const active = focusBefore
		focusBefore = null
		const root = shell
		if (now) homeFocus = active && !area?.contains(active) && root.contains(active) ? active : null
		const home = now ? null : homeFocus
		if (!now) homeFocus = null
		// After the whole tree has drawn: the Sidebar drops its own inert after this effect runs.
		void tick().then(() => {
			if (now) {
				if (!active || active === document.body || (root.contains(active) && !area?.contains(active))) park(area)
				return
			}
			const to = home?.isConnected ? home : (root.querySelector<HTMLElement>('.parasol-sidebar [aria-current="page"]') ?? root.querySelector<HTMLElement>('.parasol-sidebar .parasol-sidebar-item'))
			const lost = !active || active === document.body || !active.isConnected || area?.contains(active)
			if (to && lost && (document.activeElement === document.body || area?.contains(document.activeElement))) to.focus({ preventScroll: true })
		})
	})
	$effect(() => () => clearTimeout(moveTimer))
	// A push slides two frames after `pushed`, in a frame of its own, so what the new screen drew (a
	// page of text) is painted and the slide shows whole; home is drawn already, so going back to it
	// starts at once. Inert follows `pushed` at once either way.
	const front = framesLater(() => pushed)

	// History: a full-window app's push is an entry, so the browser's Back (and a phone's back
	// gesture) goes home. An embedded one never touches the page's history.
	const usesHistory = $derived(history ?? (fill === 'window' && !embedded))
	$effect.pre(() => {
		link.history = usesHistory
	})
	backLayer({ open: () => stacking && pushed, close: () => (pushed = false), when: () => usesHistory })
	// So a dialog outside the shell (beside it in the app's markup) knows Back is the app's to use.
	$effect.pre(() => (usesHistory ? ownsHistory() : undefined))
	// A shell inside another (a catalog example) leaves tooltips to the outer one's host, which
	// already draws every tip inside it: two hosts would draw each tip twice.
	const NESTED = 'parasol-desktop-shell-host'
	const nested = !!getContext(NESTED)
	setContext(NESTED, true)
	const outerRemembers = shellRemembers()
	provideShellRemember(() => remember ?? (!embedded && outerRemembers()))
	const outerEmbedded = shellEmbedded()
	provideShellEmbedded(() => embedded || outerEmbedded())

	let layer = $state<HTMLElement | null>(null)
	let shell = $state<HTMLElement | null>(null)
	let area = $state<HTMLElement | null>(null)
	setShadcnPortalTarget(() => layer)
	setPopupBoundary(() => shell)

	// The main landmark: the area, unless the app put its own <main> (or role="main") in it, since a
	// page has one main and it isn't nested in another (axe landmark-no-duplicate-main).
	let ownMain = $state(false)
	$effect(() => (area && !nested && !embedded ? watchOwnMain(area) : undefined))
	function watchOwnMain(el: HTMLElement) {
		let frame = 0
		const check = () => {
			frame = 0
			ownMain = !!el.querySelector('main, [role="main"]')
		}
		check()
		const changed = new MutationObserver(() => (frame ||= requestAnimationFrame(check)))
		changed.observe(el, { childList: true, subtree: true })
		return () => {
			changed.disconnect()
			cancelAnimationFrame(frame)
		}
	}

	// The popup layer is a landmark only while something is open in it (axe `region`).
	let layerUsed = $state(false)
	$effect(() => (layer && !nested ? watchLayer(layer) : undefined))
	// A closed card dialog leaves its empty box here, so "something open" is content, not a child.
	function watchLayer(el: HTMLElement) {
		let frame = 0
		const check = () => {
			frame = 0
			layerUsed = !!el.querySelector('[role]') || !!el.textContent?.trim()
		}
		check()
		const changed = new MutationObserver(() => (frame ||= requestAnimationFrame(check)))
		changed.observe(el, { childList: true, subtree: true })
		return () => {
			changed.disconnect()
			cancelAnimationFrame(frame)
		}
	}

	/** The skip link: focus to the main landmark, without changing the address (a hash router reads it). */
	function skip(e: MouseEvent) {
		e.preventDefault()
		park((ownMain && area?.querySelector<HTMLElement>('main, [role="main"]')) || area)
	}
	/** Focus on an area, only so Tab goes on from inside it; the controls inside show their own ring. */
	function park(target: HTMLElement | null | undefined) {
		if (!target) return
		// It takes focus only to move the Tab order on; the controls inside show their own ring.
		const added = !target.hasAttribute('tabindex')
		if (added) target.setAttribute('tabindex', '-1')
		const parked = !target.hasAttribute('data-focus-park')
		if (parked) target.setAttribute('data-focus-park', '')
		target.addEventListener(
			'blur',
			() => {
				if (added) target.removeAttribute('tabindex')
				if (parked) target.removeAttribute('data-focus-park')
			},
			{ once: true },
		)
		target.focus({ preventScroll: true })
	}
	// The ring follows the keyboard on text fields and is never cut off by a clipping pane (rule 24).
	$effect(() => installFocusFit())
	// Rule 95: a whole-window app's page never scrolls or bounces; its panes do.
	$effect(() => (fill === 'window' ? lockRoot() : undefined))

	/** Lock html and body for as long as the shell fills the window; give back what was there after. */
	function lockRoot() {
		const LOCK = { overflow: 'hidden', 'overscroll-behavior': 'none', height: '100%' }
		const els = [document.documentElement, document.body]
		const was = els.map((el) => Object.keys(LOCK).map((p) => el.style.getPropertyValue(p)))
		for (const el of els) for (const [p, v] of Object.entries(LOCK)) el.style.setProperty(p, v)
		// The kit's dialogs leave Bits' scroll lock off while the page is held (root-hold.ts).
		const release = holdRoot()
		return () => {
			release()
			els.forEach((el, i) =>
				Object.keys(LOCK).forEach((p, j) => {
					if (was[i][j]) el.style.setProperty(p, was[i][j])
					else el.style.removeProperty(p)
				}),
			)
		}
	}
</script>

<div
	class="parasol-desktop parasol-desktop-shell {className}"
	data-parasol-desktop-shell
	data-fill={fill}
	data-title-bar={titleBar && !stacking ? titleBarOver : undefined}
	data-inactive={inactive || undefined}
	data-phone={viewport.phone || undefined}
	data-stack={stacking ? (pushed && front.current ? 'page' : 'home') : undefined}
	data-moving={(stacking && moving) || undefined}
	data-parasol-density={density === 'large' ? 'large' : undefined}
	bind:this={shell}
	{...rest}
>
	{#if skipLink && !nested && !embedded && !stacking}<a class="parasol-skip-link" href="#{mainId}" data-traffic-lights={(titleBar && trafficLights) || undefined} onclick={skip}>Skip to content</a>{/if}
	{#if sidebar}{@render sidebar()}{/if}
	<div class="parasol-desktop-main" id={nested ? undefined : mainId} role={nested || embedded || ownMain ? undefined : 'main'} inert={(stacking && !pushed) || undefined} bind:this={area}>
		{@render children?.()}
	</div>
	{#if stacking && tabBar}
		<div class="parasol-stack-tabs" inert={pushed || undefined}>{@render tabBar()}</div>
	{/if}
	{#if titleBar && !stacking}
		<div class="parasol-titlebar" data-traffic-lights={trafficLights || undefined}>
			{#if typeof titleBar === 'function'}<div class="parasol-titlebar-content">{@render titleBar()}</div>{/if}
			{#if onsearch}
				<button type="button" class="parasol-titlebar-search" data-testid="titlebar-search" onclick={() => onsearch()}>
					<ParasolIcon name="lucide:search" class="size-4" />
					<span class="parasol-titlebar-search-text">{searchLabel}</span>
					{#if searchKeys}<span class="parasol-titlebar-search-keys"><ShortcutKeys keys={bindingKeys(searchKeys, isMacOs())} /></span>{/if}
				</button>
			{/if}
		</div>
	{/if}
	{#if link.mode === 'hidden' && link.flyout}
		<!-- The window's start edge: pointing at it flies the hidden sidebar out over the page. -->
		<div class="parasol-sidebar-edge" aria-hidden="true" onpointerenter={() => link.peek(true)} onpointerleave={() => link.peek(false)}></div>
	{/if}
	{#if overlay}{@render overlay()}{/if}
	<div class="parasol-desktop-layer" role={layerUsed ? 'region' : undefined} aria-label={layerUsed ? 'Popups' : undefined} bind:this={layer}></div>
	{#if !nested}<ShellTooltipHost root={shell} />{/if}
</div>

<style>
	.parasol-desktop-shell {
		position: relative;
		display: flex;
		width: 100%;
		height: 100%;
		min-height: 0;
		overflow: hidden;
		background: var(--background);
		color: var(--foreground);
		font-size: var(--parasol-type-body);
		line-height: 1.45;
	}
	.parasol-desktop-shell[data-fill='window'] {
		position: fixed;
		/* An app can end it above something at the window's foot: a native shell's keyboard
		   (--parasol-shell-bottom: var(--parasol-keyboard-inset, 0px)). */
		inset: 0 0 var(--parasol-shell-bottom, 0px);
		width: auto;
		height: auto;
	}
	/* A phone under a finger, at any density. Whatever it presses is 44px tall (Apple's 44pt). */
	@media (pointer: coarse) {
		.parasol-desktop-shell:is([data-stack], [data-phone]) {
			/* The least a finger's target measures, for parts drawn smaller than the sizes below (a
			   sidebar row's ⋯, a data view's toolbar, a cover's bar). Unset with a mouse. */
			--parasol-finger: var(--parasol-touch-target);
			--parasol-row-h: var(--parasol-field-row-h);
			--parasol-icon-button-md: var(--parasol-field-row-h);
			--parasol-icon-button-sm: var(--parasol-field-row-h);
			--parasol-control-h-sm: var(--parasol-field-row-h);
			--parasol-control-h-md: var(--parasol-field-row-h);
			--parasol-button-h-sm: var(--parasol-field-row-h);
			--parasol-button-h-md: var(--parasol-field-row-h);
		}
	}
	.parasol-desktop-main {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
		/* The bars at the top of a page (a Notice bar, PageHeader, PageTabs, a data view's toolbar) pad
		   by this and line up on it, first glyph and last control alike (barEdges). */
		--parasol-bar-gutter: var(--parasol-gutter);
	}
	/* The whole window on a phone or tablet that draws under its notch, status bar and home indicator
	   (the app's viewport-fit=cover): each region keeps its content inside the safe area, and its own
	   background runs under the edges. Elsewhere the insets are 0. */
	.parasol-desktop-shell[data-fill='window'] > :global(.parasol-sidebar) {
		padding-top: env(safe-area-inset-top, 0px);
		padding-bottom: env(safe-area-inset-bottom, 0px);
		padding-inline-start: env(safe-area-inset-left, 0px);
	}
	.parasol-desktop-shell[data-fill='window'] > .parasol-desktop-main {
		padding-top: env(safe-area-inset-top, 0px);
		padding-bottom: env(safe-area-inset-bottom, 0px);
		padding-inline-end: env(safe-area-inset-right, 0px);
	}
	/* Stacked, each screen is the full width: both sides. A tab bar under home keeps the bottom itself. */
	.parasol-desktop-shell[data-fill='window'][data-stack] > :global(.parasol-sidebar) {
		padding-left: env(safe-area-inset-left, 0px);
		padding-right: env(safe-area-inset-right, 0px);
	}
	.parasol-desktop-shell[data-fill='window'][data-stack]:has(> .parasol-stack-tabs) > :global(.parasol-sidebar) {
		padding-bottom: 0;
	}
	.parasol-desktop-shell[data-fill='window'][data-stack] > .parasol-desktop-main {
		padding-left: env(safe-area-inset-left, 0px);
		padding-right: env(safe-area-inset-right, 0px);
	}
	.parasol-stack-tabs {
		padding-left: env(safe-area-inset-left, 0px);
		padding-right: env(safe-area-inset-right, 0px);
	}
	/* The narrow stack: home (the sidebar, and a tab bar under it) and the page (the main area) share
	   one cell; the page sits off the end edge until pushed, then home shifts 30% the other way
	   (iOS's push). They move only while `data-moving`, on the page clock. */
	.parasol-desktop-shell[data-stack] {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr) auto;
		--parasol-stack-shift: -30%;
		/* Past the edge by the room its shadow needs, so the shadow can stay on: put on as the slide starts, it draws the whole page again. */
		--parasol-stack-in: calc(100% + var(--parasol-space-12));
	}
	.parasol-desktop-shell[data-stack]:dir(rtl) {
		--parasol-stack-shift: 30%;
		--parasol-stack-in: calc(-100% - var(--parasol-space-12));
	}
	.parasol-desktop-shell[data-stack] > :global(.parasol-sidebar) {
		grid-area: 1 / 1;
		width: auto;
		box-shadow: none;
	}
	.parasol-stack-tabs {
		grid-area: 2 / 1;
		min-width: 0;
		background: var(--sidebar);
	}
	.parasol-desktop-shell[data-stack] > .parasol-desktop-main {
		grid-area: 1 / 1 / -1 / -1;
		z-index: 1;
		background: var(--background);
		transform: translateX(var(--parasol-stack-in));
		box-shadow: var(--shadow-parasol-lg);
	}
	.parasol-desktop-shell[data-stack='page'] > .parasol-desktop-main {
		transform: none;
	}
	.parasol-desktop-shell[data-stack='page'] > :global(.parasol-sidebar),
	.parasol-desktop-shell[data-stack='page'] > .parasol-stack-tabs {
		transform: translateX(var(--parasol-stack-shift));
	}
	/* The screen that is away is off the side or under the page, inert, and stays drawn: hidden, it
	   would be drawn all over again before it could slide back in, a tenth of a second on a phone. */
	.parasol-desktop-shell[data-stack] > :global(.parasol-sidebar),
	.parasol-desktop-shell[data-stack] > .parasol-stack-tabs,
	.parasol-desktop-shell[data-stack] > .parasol-desktop-main {
		will-change: transform;
	}
	.parasol-desktop-shell[data-moving] > :global(.parasol-sidebar),
	.parasol-desktop-shell[data-moving] > .parasol-stack-tabs,
	.parasol-desktop-shell[data-moving] > .parasol-desktop-main {
		transition: transform var(--parasol-duration-page) var(--parasol-ease-sheet);
	}
	/* Home dims a little as the page covers it: a scrim over it, since a filter would draw all of it again each frame. */
	.parasol-desktop-shell[data-stack]::before {
		content: '';
		grid-area: 1 / 1 / -1 / -1;
		z-index: 1;
		background: var(--color-parasol-dialog-scrim);
		opacity: 0;
		pointer-events: none;
	}
	.parasol-desktop-shell[data-stack='page']::before {
		opacity: 0.2;
	}
	.parasol-desktop-shell[data-moving]::before {
		transition: opacity var(--parasol-duration-page) var(--parasol-ease-sheet);
	}
	/* The title bar: a row across the top; the sidebar runs up behind it, the main area starts under it. */
	.parasol-desktop-shell[data-title-bar] {
		--parasol-title-bar-h: 2.5rem;
		--parasol-traffic-lights-w: 5rem;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-rows: var(--parasol-title-bar-h) minmax(0, 1fr);
	}
	.parasol-desktop-shell[data-title-bar] > :global(.parasol-sidebar) {
		grid-column: 1;
		grid-row: 1 / -1;
		padding-top: var(--parasol-title-bar-h);
	}
	/* Over every pane: the sidebar starts under the bar too. */
	.parasol-desktop-shell[data-title-bar='all'] > :global(.parasol-sidebar) {
		grid-row: 2;
		padding-top: 0;
	}
	/* Flown out, it already starts under the bar. */
	.parasol-desktop-shell[data-title-bar] > :global(.parasol-sidebar[data-peek]) {
		padding-top: 0;
	}
	.parasol-desktop-shell[data-title-bar] > .parasol-desktop-main {
		grid-column: 2;
		grid-row: 2;
	}
	.parasol-titlebar {
		grid-column: 1 / -1;
		grid-row: 1;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		padding-inline: var(--parasol-inset) var(--parasol-title-bar-end, var(--parasol-inset));
		-webkit-app-region: drag;
		user-select: none;
	}
	.parasol-titlebar[data-traffic-lights] {
		padding-inline-start: var(--parasol-traffic-lights-w);
	}
	/* Its search field: as wide as a search box in Slack's or VS Code's title bar, narrower with the window. */
	.parasol-titlebar-search {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: min(22rem, 100%);
		min-width: 8rem;
		height: var(--parasol-control-h-sm);
		padding: 0 0.625rem;
		border-radius: var(--parasol-radius-8);
		/* An input's look, so it reads as a field on any strip: the page's fill and the input's edge.
		   Its key caps take the active tint, a step clear of that fill. */
		background: var(--background);
		box-shadow: inset 0 0 0 1px var(--input);
		color: var(--subtle-foreground);
		font-size: var(--parasol-type-body);
		text-align: start;
		--parasol-kbd-bg: var(--parasol-tint-active);
		transition: box-shadow var(--parasol-duration-fast) var(--parasol-ease-standard);
		@media (hover: hover) {
			&:hover {
				box-shadow: inset 0 0 0 1px var(--input-hover);
			}
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset);
		}
	}
	.parasol-titlebar-search-text {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* What's in the bar still takes clicks. */
	.parasol-titlebar :global(:is(button, a, input, select, textarea, [role='button'], [tabindex])) {
		-webkit-app-region: no-drag;
	}
	.parasol-titlebar-content {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		font-size: var(--parasol-type-body);
		font-weight: 600;
		color: var(--foreground-strong);
		transition: color var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	/* Another window has focus: the bar's text and the sidebar's icons go grey, as macOS dims them.
	   A one-hue theme (Hacker) sets the filter to none: its icons keep their hue and only fade. */
	.parasol-desktop-shell[data-inactive] .parasol-titlebar-content {
		color: var(--muted-foreground);
	}
	.parasol-desktop-shell[data-inactive] > :global(.parasol-sidebar svg) {
		filter: var(--parasol-inactive-icon-filter, grayscale(1));
		opacity: 0.7;
	}
	/* A strip at the window's start edge, over the main area, for the hidden sidebar's parasol-out. */
	.parasol-sidebar-edge {
		position: absolute;
		inset-block: var(--parasol-title-bar-h, 0px) 0;
		inset-inline-start: 0;
		width: 6px;
		z-index: 19;
	}
	/* The skip link: out of sight until a Tab reaches it, then at the window's top start corner. */
	.parasol-skip-link {
		position: absolute;
		top: var(--parasol-space-2);
		inset-inline-start: var(--parasol-space-2);
		z-index: 60;
		padding: var(--parasol-space-1-5) var(--parasol-space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-dialog-shadow, none);
		font-size: var(--parasol-type-body);
		text-decoration: none;
		white-space: nowrap;
	}
	.parasol-skip-link:not(:focus) {
		clip-path: inset(50%);
		width: 1px;
		height: 1px;
		padding: 0;
		border: 0;
		overflow: hidden;
	}
	/* Past the window's traffic lights in a title bar. */
	.parasol-skip-link[data-traffic-lights] {
		inset-inline-start: calc(var(--parasol-traffic-lights-w) + var(--parasol-space-2));
	}
	/* Holds portaled kit content; it takes no room and no clicks of its own. */
	.parasol-desktop-layer {
		position: absolute;
		inset: 0 auto auto 0;
		width: 0;
		height: 0;
	}
</style>
