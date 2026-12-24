<script lang="ts">
	import { Popover as PopoverPrimitive } from "bits-ui";
	import { popupBoundary } from "../../portal.js";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import { kitRoom } from "../../kitRoom.js";
	import { paperMenu } from "../../paper-menus";
	import { holdScrollAround, restoreFocusOnClose } from "../../restore-focus";
	import { menuMotionClass } from "../menu/menu.variants.js";
	import PopoverPortal from "./popover-portal.svelte";
	import { nameDialog } from "./name-dialog";
	import { clickAway } from "../../click-away";
	import { focusPastSearch } from "../../search-focus";
	import { getPopoverClose } from "./popover-close-context.js";
	import type { ComponentProps } from "svelte";
	import { keepScrollGutter } from "../../scroll-gutter";
	import { sideFit } from "../../side-fit.svelte";
	import { onlyOwnClicks } from "../../openMenu.js";
	import { phoneSheet } from "../../phone-sheet";

	let {
		ref = $bindable(null),
		class: className,
		sideOffset = 4,
		side = "bottom",
		align = "center",
		// Fixed, like the kit's menus: Bits' popover defaults to absolute (preventScroll is
		// off), which the card's overflow clip (#height) cuts off at the card's bottom edge.
		strategy = "fixed",
		// A margin from the window's edges, like the menus' and tooltips': a popover that meets an
		// edge shifts or flips to stay this far inside it (Bits' default is 0, flush).
		collisionPadding = 8,
		portalProps,
		focusFallback,
		sheet: asked,
		...restProps
	}: PopoverPrimitive.ContentProps & {
		/** Props for the portal the popover renders into (`to`, `disabled`). */
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof PopoverPortal>>;
		/** Where focus goes as it closes when what opened it is gone or hidden (Add cover, once the cover is in): else the document's first link. */
		focusFallback?: () => HTMLElement | null | undefined;
		/** On a phone it comes up as a sheet from the bottom (phone-sheet.ts). Off for one that must stay by its anchor. Default: on, and off for one that doesn't hold the focus (`trapFocus={false}`). */
		sheet?: boolean;
	} = $props();
	const sheet = $derived(asked ?? restProps.trapFocus !== false);
	keepScrollGutter();
	// Inside a DesktopShell, flip and shift against the shell, not only the window.
	const shellBoundary = popupBoundary();
	// Beside its trigger with no room on either side (a phone): below it instead.
	const fit = sideFit(() => side, shellBoundary);

	// A press outside only closes it (design rule 89); it doesn't also press what's under it.
	const close = getPopoverClose();
	/** What opened it, for holding the page still as focus goes back to it. */
	let opener: Element | null = null;
</script>

<PopoverPortal {...portalProps}>
	<!-- The edge and shadow are the popover elevation (twglobal.css): a hairline ring, a top
	     highlight and a small layered shadow, in place of shadcn's ring-1 + shadow-md. -->
	<PopoverPrimitive.Content
		bind:ref
		data-slot="popover-content"
		collisionBoundary={shellBoundary()}
		role="dialog"
		{sideOffset}
		side={fit.side}
		{align}
		{strategy}
		{collisionPadding}
		class={cn(
			menuMotionClass,
			// No taller than the room on the side it opens: when neither side has room for all of it
			// (a short window), it scrolls inside rather than running off the window's edge, as the
			// menus do. Bits' room is in screen px; the kit's UI scale zooms the content.
			"max-h-[calc(var(--bits-popover-content-available-height)/var(--parasol-ui-scale,1))] overflow-y-auto",
			// No wider than the window (less the collision margin each side): on a phone a wide
			// popover narrows rather than running off the edge.
			"max-w-[calc((100vw-16px)/var(--parasol-ui-scale,1))]",
			"bg-popover text-popover-foreground flex flex-col gap-2.5 rounded-lg p-2.5 text-body shadow-(--parasol-elevation-popover-ring) z-[var(--parasol-z-menu,70)] w-72 origin-(--bits-popover-content-transform-origin) outline-hidden",
			className
		)}
		{@attach kitRoom(() => ({ side: fit.side, align, sideOffset }))}
		{@attach fit.measure}
		{@attach paperMenu(() => restProps.customAnchor)}
		{@attach restoreFocusOnClose({ fallback: () => focusFallback?.() })}
		{@attach nameDialog()}
		{@attach clickAway(close ? () => close() : false)}
		{@attach onlyOwnClicks}
		{@attach phoneSheet(sheet && { close: () => close?.() })}
		{...restProps}
		onOpenAutoFocus={(event: Event) => {
			// Its trigger, found as it opens: Bits drops aria-controls before the close focus.
			opener = ref?.id ? document.querySelector(`[aria-controls="${CSS.escape(ref.id)}"]`) : null;
			(restProps.onOpenAutoFocus as ((e: Event) => void) | undefined)?.(event);
			// Under a finger a picker opens on its choices: its search waits for a tap.
			if (!event.defaultPrevented && restProps.trapFocus !== false && focusPastSearch(ref)) event.preventDefault();
		}}
		onCloseAutoFocus={(event: Event) => {
			(restProps.onCloseAutoFocus as ((e: Event) => void) | undefined)?.(event);
			// Bits hands focus back to the trigger without preventScroll, and Chrome scrolls a
			// trigger in a sticky header "into view": the page jumps as the popover closes.
			if (!event.defaultPrevented) holdScrollAround(opener);
		}}
	/>
</PopoverPortal>
