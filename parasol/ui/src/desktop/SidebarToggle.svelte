<!--
  The hidden sidebar's button, in the main area's header (a Sidebar with `collapse="hidden"`): it
  shows only while the sidebar is hidden, at the header's start, and brings the sidebar back.
  Hiding the sidebar slides the button over from where it sat in the sidebar as the sidebar
  closes, and the header's title makes room beside it; showing the sidebar again puts the
  keyboard on the sidebar's own button if it was on this one. Pointing at it flies the sidebar out
  over the page (the Sidebar's `flyout`), as the window's start edge does. Inside a DesktopShell only.
  An app may draw more than one (a list's bar, and a page's bar over it): the keyboard and the
  slide go to the one that isn't inside an `inert` part of the page.

  In a DesktopShell's narrow stack it is the page's Back (‹), shown while the page covers home, and
  goes home; its tooltip names where ("Back to Acme"). A header that already has a Back of its own
  for something nearer (a row's page over its list) covers this one.

    <ListHeader title="Inbox" sidebarToggle />        // or PageHeader's sidebarToggle
    <SidebarToggle />                                  // in a header of your own, first
-->
<script lang="ts">
	import { cubicOut } from 'svelte/easing'
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from './shellTooltip.svelte'
	import { sidebarLink } from './sidebar-link.svelte'
	import { EASE_OUT, motionEnabled, resolveEasing, tokenMs } from '../motion/flip'
	import { bindingKeys } from '../actions'
	import { isMacOs } from '../shortcut-keys'

	const link = sidebarLink()
	const back = $derived(!!link?.stack)
	const shown = $derived(!back && link?.mode === 'hidden')
	const backLabel = $derived(link?.home ? `Back to ${link.home}` : 'Back')
	const keys = $derived(link?.keys[0] ? bindingKeys(link.keys[0], isMacOs()) : undefined)

	/** The slot opens to the button's width (and the header's gap after it), so the title slides over. */
	function room(node: HTMLElement) {
		const duration = motionEnabled() ? tokenMs(node, '--parasol-duration-base') : 0
		const width = node.offsetWidth
		const gap = parseFloat(getComputedStyle(node.parentElement ?? node).columnGap) || 0
		return { duration, easing: cubicOut, css: (t: number) => `width:${t * width}px;margin-inline-end:${(t - 1) * gap}px;overflow:hidden` }
	}

	/**
	 * Slides the button over from the sidebar's, which it stands in for. A button in an inert part of
	 * the page (a list a full page covers) leaves the hand-off to the one in sight.
	 */
	function arrive(button: HTMLButtonElement) {
		const from = link?.from
		if (!link || !from || button.closest('[inert]')) return
		link.from = null
		if (from.focused) button.focus({ preventScroll: true })
		const duration = motionEnabled() ? tokenMs(button, '--parasol-duration-base') : 0
		if (duration <= 0) return
		// After the sidebar's own motion has started (its effect runs in this same update), so the main
		// area's slide is in what's measured; before the frame is drawn, so the button never shows for
		// a frame where it lands before sliding back to the sidebar's (a frame later, it did).
		queueMicrotask(() => {
			// The main area slides too (the sidebar's FLIP). Run in step with it, from its start, so
			// the two add up to one straight path: where the button lands, less the main area's slide.
			const main = button.closest<HTMLElement>('.parasol-desktop-main')
			const slide = main?.getAnimations().find((a) => (a.effect as KeyframeEffect | null)?.getKeyframes()[0]?.transform)
			const shown = main ? getComputedStyle(main).transform : 'none'
			const now = new DOMMatrix(shown === 'none' ? undefined : shown)
			const first = slide ? String((slide.effect as KeyframeEffect).getKeyframes()[0].transform) : 'none'
			const start = new DOMMatrix(first === 'none' ? undefined : first)
			const at = button.getBoundingClientRect()
			const dx = from.rect.left - (at.left - now.m41) - start.m41
			const dy = from.rect.top - (at.top - now.m42) - start.m42
			if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
			const timing = slide?.effect?.getTiming()
			const own = button.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
				duration: Number(timing?.duration) || duration,
				easing: timing?.easing ?? resolveEasing(button, EASE_OUT),
			})
			if (slide?.startTime != null) own.startTime = slide.startTime
		})
	}
</script>

{#if back && link}
	<span class="parasol-sidebar-show">
		<button type="button" class="parasol-sidebar-show-button" data-stack-back aria-label="Back" {@attach shellTooltip(backLabel)} onclick={() => link.back()}>
			<ParasolIcon name="lucide:chevron-left" class="size-5" />
		</button>
	</span>
{:else if shown && link}
	<span class="parasol-sidebar-show" transition:room>
		<button
			type="button"
			class="parasol-sidebar-show-button"
			aria-label="Show sidebar"
			aria-expanded="false"
			{@attach shellTooltip({ text: 'Show sidebar', keys })}
			{@attach arrive}
			onpointerenter={() => link.flyout && link.peek(true)}
			onpointerleave={() => link.flyout && link.peek(false)}
			onclick={(e) => link.show(e.detail === 0)}
		>
			<ParasolIcon name="lucide:panel-left" class="size-4" />
		</button>
	</span>
{/if}

<style>
	.parasol-sidebar-show {
		display: inline-flex;
		flex: none;
	}
	/* The sidebar's own button, as it looks there. */
	.parasol-sidebar-show-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: var(--parasol-bar-control-h, var(--parasol-control-h-md));
		height: var(--parasol-bar-control-h, var(--parasol-control-h-md));
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		background: transparent;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-icon-hover-bg);
				color: var(--foreground);
			}
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
	}
</style>
