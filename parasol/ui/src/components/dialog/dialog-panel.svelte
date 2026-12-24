<!--
  Parasol UI: Dialog.Content drawn and placed by its caller, in place (the Capturing dialog's own box).
  It gives the box the dialog role and aria-modal, and nothing else: no trap, no focus moved in
  or given back, no body scroll lock, and neither Esc nor a click outside closes it (the caller
  owns its keys and its lifetime). Mounted while closed (forceMount). Pass a `child` that spreads
  `props` and sets its own `style`: Bits UI's inline `pointer-events: auto` and `contain` would
  catch clicks while it is closed.
-->
<script lang="ts">
	import { Dialog as DialogPrimitive } from "bits-ui";
	import { keepScrollGutter } from "../../scroll-gutter";

	let {
		ref = $bindable(null),
		forceMount = true,
		trapFocus = false,
		preventScroll = false,
		preventOverflowTextSelection = false,
		onOpenAutoFocus,
		onCloseAutoFocus,
		onEscapeKeydown,
		onInteractOutside,
		...restProps
	}: DialogPrimitive.ContentProps = $props();
	keepScrollGutter();
</script>

<DialogPrimitive.Content
	bind:ref
	data-slot="dialog-panel"
	{forceMount}
	{trapFocus}
	{preventScroll}
	{preventOverflowTextSelection}
	onOpenAutoFocus={(event) => {
		event.preventDefault();
		onOpenAutoFocus?.(event);
	}}
	onCloseAutoFocus={(event) => {
		event.preventDefault();
		onCloseAutoFocus?.(event);
	}}
	onEscapeKeydown={(event) => {
		event.preventDefault();
		onEscapeKeydown?.(event);
	}}
	onInteractOutside={(event) => {
		event.preventDefault();
		onInteractOutside?.(event);
	}}
	{...restProps}
/>
