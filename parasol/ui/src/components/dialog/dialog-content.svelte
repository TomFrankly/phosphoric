<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { Dialog as DialogPrimitive } from "bits-ui";
	import { Button } from "../button/index.js";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import * as Dialog from "./index.js";
	import DialogPortal from "./dialog-portal.svelte";
	import DialogCardContent from "./dialog-card-content.svelte";
	import type { DialogLook, DialogSize, ParasolDialogVariant, SheetSide } from "./dialog-look";
	import type { Snippet } from "svelte";
	import type { ComponentProps } from "svelte";
	import { dialogKeys, focusInitial } from "./dialog-keys";
	import { isMacOs } from "../../shortcut-keys";
	import { kitHost } from "../../host";
	import { restoreFocusOnClose } from "../../restore-focus";
	import { dialogMotionClass } from "./dialog-rules";
	import { modalRoom, releaseModalRoom } from "../../modalRoom";
	import { keepScrollGutter } from "../../scroll-gutter";
	import { dialogScrollLock } from "../../root-hold";

	let {
		ref = $bindable(null),
		class: className,
		portalProps,
		children,
		showCloseButton = true,
		placement = "center",
		look,
		variant,
		returnFocus,
		growCard,
		motionMs,
		boxClass,
		overlayClass,
		size,
		side,
		solid,
		container,
		...restProps
	}: WithoutChildrenOrChild<DialogPrimitive.ContentProps> & {
		/** Props passed to the portal the dialog renders into. */
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof DialogPortal>>;
		/** The dialog's header, body and footer. */
		children: Snippet;
		/** Shows a close button in the corner. Default: true. */
		showCloseButton?: boolean;
		/**
		 * Parasol UI: `center` is upstream (centered on the window). `card` centers the dialog on the
		 * popup card, traps focus, returns it, grows the card for tall content and keeps Escape
		 * to the top dialog: dialog-card-content.svelte. Use `card` in the popup.
		 */
		placement?: "center" | "card";
		/**
		 * Parasol UI: `parasol` is the extension's dialog look (card placement only). `surface` is the kit
		 * Dialog (dialog-surface.css): always on the card, sized by `size`.
		 */
		look?: DialogLook;
		/** Parasol UI: look="surface": sm (confirms), md (forms, the default) or lg (the whole card). */
		size?: DialogSize;
		/** Parasol UI: look="surface": a Sheet from this edge (use Sheet.Content, sheet/). */
		side?: SheetSide;
		/** Parasol UI: look="surface": a solid card even while the look's panels are see-through (dialog-card-content.svelte). */
		solid?: boolean;
		/**
		 * Parasol UI: card placement or look="surface": draw the dialog inside this element (sized
		 * and centered to it, its scrim covering only it) instead of over the window. The element
		 * must be positioned. Null, the default: over the window. dialog-card-content.svelte.
		 */
		container?: HTMLElement | null;
		/** look="parasol": `modal` (a title bar with a close button over a padded body) or `confirm` (title, message and a row of buttons). */
		variant?: ParasolDialogVariant;
		/** Where focus goes when the dialog closes (default: its aria-controls trigger). */
		returnFocus?: () => Element | null | undefined;
		/** With `placement="card"` or `look="surface"`: the card grows to fit a tall dialog. Default: true. */
		growCard?: boolean;
		/** Open/close animation length (ms); 0 turns it off (an app's Disable animations setting). */
		motionMs?: number;
		/** With `placement="card"` or `look="surface"`: classes added to the card box. */
		boxClass?: string;
		/** With `placement="card"` or `look="surface"`: classes added to the overlay behind the dialog. */
		overlayClass?: string;
	} = $props();
	keepScrollGutter();

	// Parasol UI: the shared dialog keys (design rule 18) in the centred placement too.
	const mac = () => isMacOs(kitHost().os?.());
	function closeAutoFocus(event: Event) {
		releaseModalRoom(ref);
		(restProps.onCloseAutoFocus as ((e: Event) => void) | undefined)?.(event);
	}
	function openAutoFocus(event: Event) {
		(restProps.onOpenAutoFocus as ((e: Event) => void) | undefined)?.(event);
		if (event.defaultPrevented) return;
		event.preventDefault();
		focusInitial(ref, () => ref?.focus({ preventScroll: true }));
	}
</script>

{#if placement === "card" || look === "surface"}
	<DialogCardContent
		bind:ref
		class={className}
		{portalProps}
		{showCloseButton}
		{look}
		{variant}
		{returnFocus}
		{growCard}
		{motionMs}
		{boxClass}
		{overlayClass}
		{size}
		{side}
		{solid}
		{container}
		{...restProps}>
		{@render children?.()}
	</DialogCardContent>
{:else}
<DialogPortal {...portalProps}>
	<Dialog.Overlay />
	<!-- focus-ok: the dialog box is not a control; focus moves to its first control, which draws the ring -->
	<DialogPrimitive.Content
		bind:ref
		data-slot="dialog-content"
		class={cn(
			dialogMotionClass,
			"bg-popover text-popover-foreground data-closed:zoom-out-96 data-open:zoom-in-96 ring-foreground/10 grid max-w-[calc(100%_-_2rem)] gap-4 rounded-xl p-4 text-body ring-1 sm:max-w-sm fixed top-1/2 left-1/2 z-50 w-full -translate-x-1/2 -translate-y-1/2 outline-none",
			className
		)}
		preventScroll={dialogScrollLock()}
		{...restProps}
		{@attach dialogKeys(mac)}
		{@attach modalRoom()}
		{@attach restoreFocusOnClose()}
		onOpenAutoFocus={openAutoFocus}
		onCloseAutoFocus={closeAutoFocus}
	>
		{@render children?.()}
		{#if showCloseButton}
			<DialogPrimitive.Close data-slot="dialog-close">
				{#snippet child({ props })}
					<Button variant="ghost" class="absolute top-2 right-2" size="icon-sm" {...props}>
						<ParasolIcon name="lucide:x"  />
						<span class="sr-only">Close</span>
					</Button>
				{/snippet}
			</DialogPrimitive.Close>
		{/if}
	</DialogPrimitive.Content>
</DialogPortal>
{/if}
