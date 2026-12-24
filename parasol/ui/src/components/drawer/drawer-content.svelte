<!--
  Parasol UI: Drawer.Content, a slide-up drawer for phones (after the TJF theme's sheet and Vaul).
  It is the bottom Sheet (sheet-content.svelte, the surface Dialog against the bottom edge), so the
  focus trap and return, Esc, the scrim, the close rules (dialog-rules.ts: only its scrim closes
  it), the inert page behind it and the page's scroll lock are the Dialog's. On top of that:

  - A floating card, inset from the screen's edges with every corner rounded, above the bottom
    safe area (drawer.css). It opens at the default height (`--parasol-drawer-height`, 70%).
  - A grab handle at the top. Dragging it, or a Drawer.Header, down past the close point (or a
    flick down) closes the drawer; dragging it up (or a flick up) expands it to nearly the full
    height, the second snap. Controls in a drag area still take taps (drawer-drag.ts).
  - `bind:expanded` reads or sets the snap; `expandable={false}` keeps it at the default height.
  - Motion is translate and clip-path only (design rule 12), on the motion tokens; reduced motion
    and Disable animations turn it off.
-->
<script lang="ts">
	import type { ComponentProps } from 'svelte'
	import { tick, untrack } from 'svelte'
	import DialogCardContent from '../dialog/dialog-card-content.svelte'
	import { kitHost } from '../../host'
	import { drawerRoot } from './drawer-context'
	import { drawerDrag, type DrawerSnap } from './drawer-drag'
	import './drawer.css'

	let {
		ref = $bindable(null),
		expanded = $bindable(false),
		expandable = true,
		children,
		...restProps
	}: Omit<ComponentProps<typeof DialogCardContent>, 'look' | 'side' | 'size' | 'variant'> & {
		/** At the expanded snap (nearly full height) rather than the default one. */
		expanded?: boolean
		/** The card can be dragged up to the expanded snap (default true). */
		expandable?: boolean
	} = $props()

	const root = drawerRoot()
	let controller: ReturnType<typeof drawerDrag> | null = null
	/** The snap a drag just landed at, so the effect below doesn't play it a second time. */
	let landed: DrawerSnap | null = null
	let shown: boolean | null = null

	$effect(() => {
		const el = ref
		if (!el) return
		// Each time it opens, it opens at the default height.
		untrack(() => {
			expanded = false
			shown = false
		})
		const c = drawerDrag(el, {
			expandable: () => expandable,
			snap: () => (expanded ? 'expanded' : 'default'),
			land: async (snap) => {
				const next = snap === 'expanded'
				if (next !== expanded) {
					landed = snap
					expanded = next
				}
				await tick()
			},
			close: () => root?.close() ?? true,
			still: () => kitHost().animationDuration?.('long') === 0,
		})
		controller = c
		return () => {
			c.destroy()
			if (controller === c) controller = null
		}
	})

	// A snap set from outside (bind:expanded) slides there; one a drag landed at is already there.
	$effect(() => {
		const want = expanded && expandable
		untrack(() => {
			if (shown === null || shown === want) return
			shown = want
			if (landed !== null) {
				landed = null
				return
			}
			controller?.snapTo(want ? 'expanded' : 'default')
		})
	})
</script>

<DialogCardContent
	bind:ref
	look="surface"
	side="bottom"
	data-drawer=""
	data-snap={expanded && expandable ? 'expanded' : 'default'}
	{...restProps}>
	<div data-slot="drawer-handle" data-drawer-drag="" aria-hidden="true"></div>
	{@render children?.()}
</DialogCardContent>
