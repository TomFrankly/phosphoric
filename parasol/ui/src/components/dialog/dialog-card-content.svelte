<!--
  Parasol UI: Dialog.Content with placement="card" — the kit Dialog centred on the popup card.
  Promoted from the candidate 28 decision prototype (UI Lab Decisions, CardDialogContent).

  The upstream content is `fixed top-1/2 left-1/2` over a `fixed inset-0` overlay, so it
  centres on the iframe. In the page popup the iframe is only the card until something
  grows it (a Dev Tools window, a menu near the edge: html.parasol-viewport-cover); then an
  upstream dialog lands in the middle of the page. Here the overlay and the content sit in
  a fixed box that is the card's box: the whole frame normally (side panel, extension
  windows and the page popup all have card = frame), and the --parasol-cover-* rect in cover
  mode, the box Overlays.svelte puts today's Modal over while a tool is open.

  Inside the box, a wrapper lays the content out like Modal's: centred, 16px from the sides,
  at the card's UI scale (KitHost.dialogLayoutClass: the extension's `parasol-popup-menu-scale`). Bits UI does the rest: focus
  trap, Escape (only the top layer closes), outside click, body scroll lock,
  aria-labelledby / -describedby. KitHost.dialogRoom (the extension's cardDialogRoom) grows the card for a tall dialog.

  Around Bits UI:
  - Focus return. A body that focuses its own field on mount (TextInput focusOnMount) runs
    before Bits UI's focus scope records where focus was, so on close focus went to <body>.
    Close focuses `returnFocus()` (a host's overlay layer passes the element focused when the
    dialog was asked for), else a trigger linked by aria-controls, else Bits UI's memory. Focus that
    already moved somewhere real (another dialog took it) is left alone.
  - look="surface" (dialog-surface.css): the kit card surface and elevation on the motion
    tokens, `size` sm / md / lg, or `side` for a Sheet (sheet/). Only a click on its own scrim
    closes it (surfaceDismisses, dialog-rules.ts): a click anywhere else, such as back in the
    dialog after a nested menu closed, or in a menu portaled outside it, never does.
  - Outside click. The app's own menus, their scrim and tooltips live in the floating
    layer, outside the dialog: a click there (picking a folder in a menu) is not an outside
    click. Neither is a click on a toast.
  - Escape. Overlays.svelte leaves Escape alone while a kit dialog is open (its handler ran
    first and closed the Modal or Dev Tools underneath too).
  - Inside a container: `container` (an element) draws the box, scrim and dialog in that element
    instead of over the window, sized and centered to it (the box is a size container, so a
    dialog's own CSS can scale with `cq*` units), with no body scroll lock: an app shown in a
    frame on a larger page gets its dialog over the app, not the page. Only the rest of the
    container goes inert, and a pointer down on the page outside it closes the dialog
    (containedDismisses), as the CommandPalette's `container` does. The element must be
    positioned (`position: relative` or the like) and clip its content.
  - Keys (design rule 18, dialog-keys.ts): focus opens on the safest useful control (a field,
    Cancel for a destructive action that can't be undone, else the primary); ↵ / ⌘↵ press the
    Dialog.Action; ← → move between the footer's buttons.
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import { Dialog as DialogPrimitive } from 'bits-ui'
	import { Button } from '../button/index.js'
	import { cn, type WithoutChildrenOrChild } from '../../utils.js'
		import { modalRoom, releaseModalRoom } from '../../modalRoom'
	import DialogPortal from './dialog-portal.svelte'
	import {
		setDialogLook,
		type DialogLook,
		type DialogSize,
		type ParasolDialogVariant,
		type SheetSide,
	} from './dialog-look'
	import { containedDismisses, dialogMotionClass, surfaceDismisses, surfaceMotionMs } from './dialog-rules'
	import './dialog-surface.css'
	import { dialogKeys, focusInitial } from './dialog-keys'
	import { isMacOs } from '../../shortcut-keys'
	import { kitHost } from '../../host'
	import { restoreFocusOnClose } from '../../restore-focus'
	import type { ComponentProps, Snippet } from 'svelte'
	import { keepScrollGutter } from '../../scroll-gutter'
	import { dialogScrollLock } from '../../root-hold'

	let {
		ref = $bindable(null),
		class: className,
		boxClass,
		overlayClass,
		portalProps,
		children,
		showCloseButton = true,
		look = 'kit',
		variant = 'modal',
		returnFocus,
		growCard = true,
		motionMs,
		size = 'md',
		side,
		solid = false,
		container = null,
		onInteractOutside,
		onCloseAutoFocus,
		onOpenAutoFocus,
		...restProps
	}: WithoutChildrenOrChild<DialogPrimitive.ContentProps> & {
		/** Classes for the card box (the UI Lab passes its dark column's classes). */
		boxClass?: string
		/** Classes added to the overlay behind the dialog. */
		overlayClass?: string
		/** Props passed to the portal the dialog renders into. */
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof DialogPortal>>
		/** The dialog's header, body and footer. */
		children: Snippet
		/** Shows a close button in the corner. Default: true. */
		showCloseButton?: boolean
		/** The dialog's look: `kit`, `parasol` (the extension's) or `surface` (the kit Dialog). Default: 'kit'. */
		look?: DialogLook
		/** look="parasol": `modal` (a title bar with a close button over a padded body) or `confirm` (title, message and a row of buttons). Default: 'modal'. */
		variant?: ParasolDialogVariant
		/** Where focus goes when the dialog closes (default: its aria-controls trigger). */
		returnFocus?: () => Element | null | undefined
		/** Grow the popup card to fit a tall dialog (default true). */
		growCard?: boolean
		/** Open/close animation length; 0 turns it off (an app's Disable animations setting). */
		motionMs?: number
		/** look="surface": the dialog's width (default md). Ignored with `side`. */
		size?: DialogSize
		/** look="surface": a Sheet from this edge of the card instead of a centered dialog. */
		side?: SheetSide
		/**
		 * look="surface": a solid card even while the look's panels are see-through (Tint, Glass,
		 * Frost, look.css), like a window rather than a popover. For a dialog that holds a data
		 * view or anything else with solid sticky parts, which would sit on the glass as a slab.
		 */
		solid?: boolean
		/**
		 * Draws the dialog inside this element (sized and centered to it, its scrim covering only
		 * it) instead of over the whole window. The element must be positioned. Null, the default:
		 * over the window.
		 */
		container?: HTMLElement | null
	} = $props()
	keepScrollGutter()

	setDialogLook(() => ({ look, variant }))
	const parasolLook = $derived(look === 'parasol')
	const surface = $derived(look === 'surface')
	const surfaceAttrs = $derived(
		surface ? { 'data-parasol-surface': '', 'data-side': side } : {},
	)
	let overlay = $state<HTMLElement | null>(null)

	let box = $state<HTMLElement | null>(null)

	function triggerOf(id: string | undefined): HTMLElement | null {
		if (!id) return null
		const el = document.querySelector(`[aria-controls="${CSS.escape(id)}"]`)
		return el instanceof HTMLElement ? el : null
	}

	function returnTarget() {
		const target = returnFocus?.()
		return target instanceof HTMLElement ? target : null
	}

	function closeAutoFocus(event: Event) {
		releaseModalRoom(ref)
		onCloseAutoFocus?.(event)
		if (event.defaultPrevented) return
		const active = document.activeElement
		// Focus already somewhere real: another dialog took it, or an action moved it.
		const lost =
			!active ||
			active === document.body ||
			!active.isConnected ||
			!!ref?.contains(active) ||
			!!box?.contains(active)
		if (!lost) {
			event.preventDefault()
			return
		}
		const target = returnFocus?.() ?? triggerOf(ref?.id)
		if (!(target instanceof HTMLElement) || !target.isConnected) return
		event.preventDefault()
		target.focus({ preventScroll: true })
	}

	function openAutoFocus(event: Event) {
		onOpenAutoFocus?.(event)
		if (event.defaultPrevented) return
		// Bits UI would focus the first tabbable (Cancel, or a header button): pick per rule 18.
		event.preventDefault()
		focusInitial(ref, () => ref?.focus({ preventScroll: true }))
	}

	const mac = () => isMacOs(kitHost().os?.())

	function interactOutside(event: PointerEvent) {
		onInteractOutside?.(event)
		const target = event.target
		if (surface) {
			if (!(container ? containedDismisses(target, overlay, container) : surfaceDismisses(target, overlay))) event.preventDefault()
			return
		}
		if (!(target instanceof Element) || !box) return
		if (box.contains(target)) return
		if (target.closest('[data-parasol-floating-layer], [data-parasol-toast]')) event.preventDefault()
	}

	const motion = $derived(motionMs === undefined ? undefined : `${motionMs}ms`)
	// The surface follows the Disable animations setting on its own.
	const surfaceMs = $derived(surface ? surfaceMotionMs(motionMs, { getAnimationDuration: kitHost().animationDuration }) : undefined)
	const motionStyle = $derived(
		surface ?
			surfaceMs === undefined ? undefined : `--parasol-modal-duration: ${surfaceMs}ms`
		: motion ? `animation-duration: ${motion}`
		: undefined,
	)
</script>

<DialogPortal {...portalProps} to={container ?? portalProps?.to}>
	<div
		class={cn('parasol-card-dialog-box', boxClass)}
		data-slot="dialog-card-box"
		data-contained={container ? '' : undefined}
		data-parasol-dialog={parasolLook ? variant : undefined}
		bind:this={box}>
		<DialogPrimitive.Overlay
			bind:ref={overlay}
			data-slot="dialog-overlay"
			data-parasol-dialog={parasolLook ? variant : undefined}
			{...surfaceAttrs}
			style={motionStyle}
			class={cn(
				surface ? 'absolute inset-0 isolate' : (
					dialogMotionClass + ' absolute inset-0 isolate'
				),
				parasolLook || surface ? '' : 'rounded-[inherit] bg-black/10 supports-backdrop-filter:backdrop-blur-xs',
				overlayClass,
			)} />
		<div
			class={cn('parasol-card-dialog-layout', kitHost().dialogLayoutClass)}
			data-slot="dialog-layout"
			{...surfaceAttrs}>
			<!-- focus-ok: the dialog box is not a control; focus moves to its first control, which draws the ring -->
			<DialogPrimitive.Content
				bind:ref
				data-slot="dialog-content"
				data-placement="card"
				data-parasol-dialog={parasolLook ? variant : undefined}
				{...surfaceAttrs}
				data-size={surface && !side ? size : undefined}
				data-parasol-solid={surface && solid ? '' : undefined}
				style={motionStyle}
				class={cn(
					surface ? '' : (
						dialogMotionClass + ' outline-none'
					),
					surface ? ''
					: parasolLook ?
						'data-closed:zoom-out-[0.98] data-open:zoom-in-[0.98]'
					:	'bg-popover text-popover-foreground data-closed:zoom-out-96 data-open:zoom-in-96 ring-foreground/10 relative grid max-h-[calc(100%_-_24px)] w-full max-w-sm gap-4 overflow-auto rounded-xl p-4 text-body ring-1',
					className,
				)}
				{@attach growCard ? kitHost().dialogRoom?.() : undefined}
				{@attach dialogKeys(mac)}
				{@attach modalRoom()}
				{@attach restoreFocusOnClose({ opener: returnTarget })}
				onInteractOutside={interactOutside}
				onCloseAutoFocus={closeAutoFocus}
				onOpenAutoFocus={openAutoFocus}
				preventScroll={!container && dialogScrollLock()}
				{...restProps}>
				{@render children?.()}
				{#if showCloseButton}
					<DialogPrimitive.Close data-slot="dialog-close">
						{#snippet child({ props })}
							<Button
								variant="ghost"
								class="absolute top-2 right-2"
								size="icon-sm"
								{...props}>
								<ParasolIcon name="lucide:x" />
								<span class="sr-only">Close</span>
							</Button>
						{/snippet}
					</DialogPrimitive.Close>
				{/if}
			</DialogPrimitive.Content>
		</div>
	</div>
</DialogPortal>

<style>
	/* The card's box: the whole frame (the extension moves it onto the card in a grown page-popup
	   iframe, src/styles/shadcn-theme.css). */
	/* The portal (and so this box) stays mounted while the dialog is closed: it must never
	   take clicks itself. The overlay and content take them while open. */
	.parasol-card-dialog-box {
		position: fixed;
		inset: 0;
		/* While a menu or popover has grown the page-popup iframe below the card, the box stays
		   the card's height (popup.svelte.ts addExtraHeight sets the var): the dialog doesn't
		   jump down and its scrim doesn't cover the room under the card. */
		bottom: auto;
		height: var(--parasol-card-rest-height, 100%);
		/* Under the menus, popovers and tooltips opened from inside it (--parasol-z-*). */
		z-index: var(--parasol-z-dialog, 60);
		pointer-events: none;
	}
	/* Inside a container: its box, not the window's. A size container, so a dialog can scale its
	   margins to the room it has (cqw / cqh). */
	.parasol-card-dialog-box[data-contained] {
		position: absolute;
		bottom: 0;
		height: auto;
		container-type: size;
	}
	.parasol-card-dialog-box > :global([data-slot='dialog-overlay']),
	.parasol-card-dialog-layout > :global(*) {
		pointer-events: auto;
	}
	/* Centred, 16px from the sides, like Modal's wrapper. A host can scale it
	   (KitHost.dialogLayoutClass: the extension's popup scale box, src/styles/shadcn-theme.css). */
	.parasol-card-dialog-layout {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		min-width: 0;
		padding-inline: 1rem;
		pointer-events: none;
	}
</style>
