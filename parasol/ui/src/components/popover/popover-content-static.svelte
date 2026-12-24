<!--
  Parasol UI: Popover.Content without the floating placement. For a popover that places itself (the Data
  Picker popover measures its anchor, its caret and the card, and writes its own left / top /
  max-height; picker-placement.ts), in place: no portal, no Floating UI wrapper, no classes of
  the kit's own, so the caller draws and places the box.

  What Bits UI still does: the dialog role, `data-state`, the layer stack (a menu opened from
  inside it sits above it). What it does not: close it (the caller decides: Esc is the flow
  editor's, a click outside is the caller's own hit test), trap focus, move focus in or give it
  back, or lock selection. Pass `child` to put the box's own element (and its Svelte transitions)
  in the caller's template, so its scoped styles apply.
-->
<script lang="ts">
	import { Popover as PopoverPrimitive } from "bits-ui";
	import { keepScrollGutter } from "../../scroll-gutter";

	let {
		ref = $bindable(null),
		trapFocus = false,
		preventScroll = false,
		preventOverflowTextSelection = false,
		interactOutsideBehavior = "ignore",
		escapeKeydownBehavior = "ignore",
		onOpenAutoFocus,
		onCloseAutoFocus,
		...restProps
	}: PopoverPrimitive.ContentStaticProps = $props();
	keepScrollGutter();
</script>

<PopoverPrimitive.ContentStatic
	bind:ref
	data-slot="popover-content-static"
	role="dialog"
	{trapFocus}
	{preventScroll}
	{preventOverflowTextSelection}
	{interactOutsideBehavior}
	{escapeKeydownBehavior}
	onOpenAutoFocus={(event) => {
		// Focus is the caller's (the picker's takeFocus, the field being typed in).
		event.preventDefault();
		onOpenAutoFocus?.(event);
	}}
	onCloseAutoFocus={(event) => {
		event.preventDefault();
		onCloseAutoFocus?.(event);
	}}
	{...restProps}
/>
