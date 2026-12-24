<!--
  Parasol UI: Dialog.Root (and Sheet.Root): Bits UI's root, plus `unsaved`. While it's true, closing
  the dialog by hand (Esc, a click outside, its close or Cancel button, a drag, the browser's Back)
  asks "Discard changes?" first. The app closing it (`open = false`, once it has saved) doesn't ask.
-->
<script lang="ts">
	import { Dialog as DialogPrimitive } from "bits-ui";
	import DialogDanger from "./dialog-danger.svelte";
	import { guardUnsaved } from "./unsaved-guard.svelte.js";
	import { backLayer } from "../../back-layer.svelte.js";
	import { hasBackLayer } from "../../back-layers.js";

	let {
		open = $bindable(false),
		unsaved,
		onOpenChange,
		children,
		...restProps
	}: DialogPrimitive.RootProps & {
		/** The dialog holds something the person typed or changed that isn't saved, or a function that says so. While it's true, Esc, a click outside, the close and Cancel buttons, a drag and the browser's Back ask "Discard changes?" first. Setting `open` to false never asks. */
		unsaved?: boolean | (() => boolean);
	} = $props();

	let asking = $state(false);
	const holds = () => open && (typeof unsaved === "function" ? unsaved() : !!unsaved);
	const dirty = guardUnsaved(holds);

	function change(next: boolean) {
		open = next;
		onOpenChange?.(next);
	}
	/** Closes it as a click outside does: false when it asks first, and stays open. */
	export function close(): boolean {
		if (holds()) {
			asking = true;
			return false;
		}
		change(false);
		return true;
	}
	// The app closed it while it asked.
	$effect(() => {
		if (!open) asking = false;
	});
	// The browser's Back closes it, as a click outside does: on a phone, and anywhere it holds
	// something unsaved or is open over a dialog that does.
	backLayer({ open: () => open, close: () => void close(), when: (usual) => dirty() || usual || hasBackLayer() });
</script>

<DialogPrimitive.Root bind:open={() => open, () => {}} onOpenChange={(next) => (next ? change(true) : close())} {...restProps}>
	{@render children?.()}
	{#if unsaved !== undefined}
		<DialogDanger
			bind:open={asking}
			title="Discard changes?"
			description="What you typed here isn’t saved."
			cancelLabel="Keep editing"
			actionLabel="Discard"
			onconfirm={() => change(false)}
			data-testid="discard-changes" />
	{/if}
</DialogPrimitive.Root>
