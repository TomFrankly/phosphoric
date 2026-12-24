<!--
  A side pane beside the main area (Obsidian's right sidebar: outline, properties, backlinks),
  with rules for when there isn't room. A DockPane underneath: drag its edge to resize, double-click to reset, `id`
  remembers its width and whether it's open, and its width eases open and shut (none under reduced
  motion).

  - The window narrowing shuts it (DockPane `collapse`), and widening opens it again.
  - Opened by someone while there's no room (its button, a key, a menu: anything that sets `open`),
    it floats over the main area's edge instead (DockPane `float`): its bar level with the main
    area's, not pushing or cropping it. The window opening it again never floats it.
  - Floating, it shuts with Escape (inside it, or with the keyboard still on its button), a click
    anywhere in `within` outside it (the click goes on to what it hit), or its own Close (the app's:
    `children` is told `floating`, and the wrapper has `data-floating`, since a floating pane
    covers the button that opened it). The window widening docks it without shutting it; from then
    on a narrowing shuts it again.
  - Opened floating from its button, the keyboard goes into it, so Escape shuts it. Shut with the
    keyboard in it, the keyboard goes back to its button (whichever of `toggles` is on screen).

  The row it sits in needs `position: relative` (DockPane's float).

    <div class="relative flex min-h-0 flex-1">
      <div class="min-w-0 flex-1">…</div>
      <SidePane id="app-right-pane" bind:open label="Right pane width" toggles="[data-testid='right-pane-toggle']">
        {#snippet children({ floating })}…{/snippet}
      </SidePane>
    </div>
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte'
	import DockPane from './DockPane.svelte'
	import { readPersisted } from '../persisted.svelte'

	let {
		id,
		side = 'end',
		open = $bindable(),
		size = $bindable(),
		defaultSize = 380,
		min = 280,
		max = 560,
		room = 480,
		label = 'Pane width',
		toggles = '[data-parasol-pane-toggle]',
		within,
		onclosed,
		children,
	}: {
		/** Remembers the width and open state under this name (DockPane `id`). */
		id?: string
		/** Which side of the main area the pane is on. Default: 'end'. */
		side?: 'start' | 'end'
		/** The pane is showing. Bindable: set it from the pane's button, a key or a menu. */
		open?: boolean
		/** The pane's width (px). Bindable. */
		size?: number
		/** The width it starts at, and what a double-click resets to (380). */
		defaultSize?: number
		/** The narrowest it gets (px). Default: 280. */
		min?: number
		/** The widest it gets (px). Default: 560. */
		max?: number
		/** Width the rest of the row always keeps: below it the pane shuts, or floats when opened. */
		room?: number
		/** The divider's accessible name. */
		label?: string
		/** A selector for the buttons that open and shut it: a click on one isn't a click outside, and focus goes back to one. */
		toggles?: string
		/** Where a click outside shuts it while it floats (default: the row's nearest `main`, else the document). */
		within?: HTMLElement | null
		/** It has finished shutting (DockPane `onclosed`). */
		onclosed?: () => void
		/** The pane's content; gets `{ floating }`, true while it lies over the main area (show a Close then). */
		children: Snippet<[{ floating: boolean }]>
	} = $props()

	// Open or not as it was left (DockPane keeps it under `id`), else open.
	untrack(() => {
		if (open === undefined) open = id ? readPersisted<{ open?: boolean }>(`parasol:dock:${id}`, { open: true }).open !== false : true
	})
	/** It may float over the main area: set as someone opens it, dropped once it docks or shuts. */
	let floats = $state(false)
	/** It floats open now (DockPane's `data-floating` with `data-open`). */
	let floating = $state(false)
	let dock = $state<HTMLElement | null>(null)
	/** Set while DockPane itself opens or shuts it (the window, a drag, Escape), not someone's button. */
	let byPane = false
	const setOpen = (v: boolean) => {
		if (v === !!open) return
		byPane = true
		open = v
	}
	let was = untrack(() => !!open)
	$effect.pre(() => {
		const now = !!open
		const pane = byPane
		byPane = false
		if (now === was) return
		was = now
		untrack(() => {
			if (now) {
				if (!pane) floats = true
				return
			}
			floats = false
			// Shut with the keyboard in it: back to its button, not lost in the shut (inert) pane.
			if (dock?.contains(document.activeElement)) void tick().then(() => visibleToggle()?.focus())
		})
	})

	/** The pane's button that's on screen. */
	const visibleToggle = () => [...document.querySelectorAll<HTMLElement>(toggles)].find((b) => b.getClientRects().length > 0 && !b.closest('[inert]'))
	const isToggle = (t: Element | null) => !!t?.closest?.(toggles)

	function watch(node: HTMLElement) {
		const d = node.closest<HTMLElement>('.parasol-dock')
		if (!d) return
		dock = d
		const read = () => {
			// Shut, DockPane keeps it floating until it has slid away: it isn't floating open then.
			const now = d.hasAttribute('data-floating') && d.hasAttribute('data-open')
			// Docked while open: from now on the window shuts it again.
			if (!now && d.hasAttribute('data-open')) floats = false
			if (now && !floating) {
				// Opened from its button (or a menu): the keyboard goes into it, so Escape shuts it.
				const at = document.activeElement
				if (!at || at === document.body || isToggle(at)) node.querySelector<HTMLElement>('[role="tab"][aria-selected="true"], button, [tabindex="0"]')?.focus({ preventScroll: true })
			}
			floating = now
		}
		const seen = new MutationObserver(read)
		seen.observe(d, { attributes: true, attributeFilter: ['data-floating', 'data-open'] })
		read()
		return () => {
			seen.disconnect()
			dock = null
		}
	}

	// A click in the main area shuts a floating pane, and goes on to what it clicked.
	$effect(() => {
		if (!floating) return
		const area = within ?? dock?.parentElement?.closest('main') ?? document.documentElement
		const down = (e: PointerEvent) => {
			const t = e.target as Element | null
			if (!t || !area.contains(t) || dock?.contains(t) || isToggle(t)) return
			open = false
		}
		// Escape with the keyboard still on its button shuts it too (inside the pane, DockPane does).
		const key = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
			if (!isToggle(e.target as Element | null)) return
			e.preventDefault()
			open = false
		}
		window.addEventListener('pointerdown', down, true)
		window.addEventListener('keydown', key)
		return () => {
			window.removeEventListener('pointerdown', down, true)
			window.removeEventListener('keydown', key)
		}
	})
</script>

<DockPane {id} {side} {defaultSize} {min} {max} {room} {label} {onclosed} collapse float={floats} bind:open={() => !!open, setOpen} bind:size>
	<div class="parasol-side-pane" data-floating={floating || undefined} {@attach watch}>
		{@render children({ floating })}
	</div>
</DockPane>

<style>
	.parasol-side-pane {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		background: var(--background);
	}
</style>
