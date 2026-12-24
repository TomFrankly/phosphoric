<!--
  Parasol UI: Dialog.Overlay drawn by its caller, in place. The Capturing dialog keeps its own scrim
  (fade and blur in, quicker out) and its own box: they stay mounted while the dialog is
  closed (forceMount) and the caller's classes and transitions show and hide them. No classes
  of the kit's, no portal. Bits UI's inline `pointer-events: auto` would catch clicks while the
  dialog is closed, so pass a `child` that spreads `props` and sets its own `style`.
-->
<script lang="ts">
	import { Dialog as DialogPrimitive } from "bits-ui";

	let {
		ref = $bindable(null),
		forceMount = true,
		...restProps
	}: DialogPrimitive.OverlayProps = $props();
</script>

<DialogPrimitive.Overlay
	bind:ref
	data-slot="dialog-scrim"
	{forceMount}
	{...restProps}
/>
