<!--
  The desktop shells' one tooltip: the kit Tooltip in the extension's look, driven by the
  shellTooltip() attachment. DesktopShell renders it once (inside its portal context, so the
  tooltip draws in the shell's layer with the density and theme); it stays mounted and moves
  between triggers. Same behaviour as the kit Tooltip, without a host overlay layer:
  - opens after TOOLTIP_DELAY_MS; once one has shown, the next opens at once until the pointer
    has been off every tooltip control for TOOLTIP_SKIP_DELAY_MS;
  - never while the app's Show tooltips is off, its trigger's menu is open, or right after
    coming back to the window (tooltip-rules.svelte.ts);
  - opens on keyboard focus too; Escape closes it, and only it;
  - on top of the trigger, centred, with the arrow; the kit flips and shifts it inside the window
    and inside the shell its trigger is in (a nested shell's, not this host's).
  Only shows tips whose trigger is inside this shell (`root`), so shells side by side in a
  gallery keep their own.
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import { Tooltip as TooltipPrimitive } from 'bits-ui'
	import * as Tooltip from '../components/tooltip'
	import {
		TOOLTIP_DELAY_MS,
		tooltipKeysClass,
	} from '../components/tooltip/tooltip.variants'
	import { shortcutKeys } from '../shortcut-keys'
	import { hideShellTooltip, noteShellTipShown, shellTipsWarm, shellTooltipState, type ShellTip } from './shellTooltip.svelte'
	import { tooltipAllowed } from '../components/tooltip/tooltip-rules.svelte'

	let { root }: {
		/** The shell's element: only tips whose trigger is inside it show. */
		root: HTMLElement | null
	} = $props()

	const CONTENT_ID = 'parasol-shell-tooltip'
	/** Longer than the tooltip's close animation. */
	const RELEASE_AFTER_MS = 500

	const wanted = $derived.by(() => {
		const current = shellTooltipState.current
		return current && root?.contains(current.anchor) && current.anchor.isConnected && tooltipAllowed(current.anchor) ? current : null
	})

	/** The tip on screen (kept while the close animation runs). */
	let shown = $state<{ tip: ShellTip; anchor: HTMLElement } | undefined>(undefined)
	let open = $state(false)

	$effect(() => {
		const next = wanted
		if (!next) {
			untrack(() => (open = false))
			return
		}
		const wasOpen = untrack(() => open)
		shown = next
		// The timing: once one has shown, the next opens at once until the pointer has been off
		// every tooltip control for TOOLTIP_SKIP_DELAY_MS (shellTooltip's `warm`).
		if (wasOpen || shellTipsWarm()) {
			open = true
			noteShellTipShown()
			return
		}
		open = false
		const timer = setTimeout(() => {
			// Its menu may have opened, or the switch gone off, while it waited.
			if (!tooltipAllowed(next.anchor)) return
			open = true
			noteShellTipShown()
		}, TOOLTIP_DELAY_MS)
		return () => clearTimeout(timer)
	})

	// Its trigger's menu opening (aria-expanded) closes the tip: the menu is what you're looking at.
	$effect(() => {
		const anchor = open ? shown?.anchor : undefined
		if (!anchor || typeof MutationObserver === 'undefined') return
		const watch = new MutationObserver(() => {
			if (!tooltipAllowed(anchor)) hideShellTooltip()
		})
		watch.observe(anchor, { attributes: true, attributeFilter: ['aria-expanded'] })
		return () => watch.disconnect()
	})

	// Once closed and its close animation is over, let go of the tip: holding its anchor would
	// keep a removed trigger, and the whole tree it was in, in memory (leaks.spec.ts).
	$effect(() => {
		if (open || wanted || !shown) return
		const timer = setTimeout(() => (shown = undefined), RELEASE_AFTER_MS)
		return () => clearTimeout(timer)
	})

	// Escape closes the tooltip and only it (before a dialog's own Escape sees the key).
	$effect(() => {
		if (!open) return
		const onKey = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.preventDefault()
			event.stopImmediatePropagation()
			hideShellTooltip()
		}
		window.addEventListener('keydown', onKey, true)
		return () => window.removeEventListener('keydown', onKey, true)
	})

	// A tip left open (by keyboard focus) closes when what's under it scrolls or the pointer
	// moves anywhere but its trigger: it never stays up while you work elsewhere.
	$effect(() => {
		const anchor = open ? shown?.anchor : undefined
		if (!anchor) return
		const onScroll = (event: Event) => {
			const target = event.target
			if (target instanceof Document || (target instanceof Node && target.contains(anchor))) hideShellTooltip()
		}
		const onMove = (event: PointerEvent) => {
			if (event.pointerType === 'touch') return
			if (!(event.target instanceof Node && anchor.contains(event.target))) hideShellTooltip()
		}
		window.addEventListener('scroll', onScroll, true)
		window.addEventListener('pointermove', onMove, true)
		return () => {
			window.removeEventListener('scroll', onScroll, true)
			window.removeEventListener('pointermove', onMove, true)
		}
	})

	// Name the trigger's tooltip for assistive tech while it is open.
	$effect(() => {
		const anchor = open ? shown?.anchor : undefined
		if (!anchor) return
		const ids = (anchor.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
		if (ids.includes(CONTENT_ID)) return
		anchor.setAttribute('aria-describedby', [...ids, CONTENT_ID].join(' '))
		return () => {
			const rest = (anchor.getAttribute('aria-describedby') ?? '')
				.split(/\s+/)
				.filter((id) => id && id !== CONTENT_ID)
			if (rest.length) anchor.setAttribute('aria-describedby', rest.join(' '))
			else anchor.removeAttribute('aria-describedby')
		}
	})

	const caps = $derived(shortcutKeys(shown?.tip.keys))
	/**
	 * A tip for a control under the shell's title bar stays out of the bar (it drags the window, and
	 * a web app's window buttons sit on it, drawn over anything there): it opens below instead.
	 */
	function titleBarRoom(anchor: Element): number {
		const bar = anchor.closest('[data-parasol-desktop-shell]')?.querySelector(':scope > .parasol-titlebar')
		return bar && !bar.contains(anchor) ? Math.max(0, bar.getBoundingClientRect().bottom) : 0
	}
</script>

<Tooltip.Provider>
	<TooltipPrimitive.Root
		{open}
		disableHoverableContent
		onOpenChange={(next) => {
			if (!next) hideShellTooltip()
		}}>
		{#if shown}
			<Tooltip.Content
				id={CONTENT_ID}
				role="tooltip"
				data-parasol-shell-tooltip=""
				customAnchor={shown.anchor}
				collisionBoundary={shown.anchor.closest('[data-parasol-desktop-shell]') ?? undefined}
				collisionPadding={{ top: titleBarRoom(shown.anchor) }}
				side="top"
				escapeKeydownBehavior="defer-otherwise-close"
				interactOutsideBehavior="defer-otherwise-ignore"
				class="pointer-events-none z-[var(--parasol-z-tooltip,75)]">
				<span class="flex min-w-0 max-w-full items-center gap-(--parasol-tooltip-gap)">
					<span class="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">{shown.tip.text}</span>
					{#if caps.length}
						<span class="parasol-shell-keys {tooltipKeysClass}">
							{#each caps as cap, i (i)}<kbd data-slot="kbd">{cap}</kbd>{/each}
						</span>
					{/if}
				</span>
			</Tooltip.Content>
		{/if}
	</TooltipPrimitive.Root>
</Tooltip.Provider>

<style>
	/* The extension's key caps (core/shortcut/ShortcutKeys.svelte), on the tooltip's fill. */
	.parasol-shell-keys {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		flex: none;
	}
	kbd {
		box-sizing: border-box;
		display: inline-grid;
		place-items: center;
		min-width: 18px;
		height: 18px;
		padding: 0 4px;
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-kbd-bg);
		color: var(--parasol-kbd-fg);
		font-family: inherit;
		font-size: var(--parasol-type-caption);
		font-weight: 550;
		line-height: 1;
		letter-spacing: 0;
		white-space: nowrap;
	}
</style>
