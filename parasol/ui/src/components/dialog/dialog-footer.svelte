<script lang="ts">
	import { Dialog as DialogPrimitive } from "bits-ui";
	import { Button } from "../button/index.js";
	import { cn, type WithElementRef } from "../../utils.js";
	import type { HTMLAttributes } from "svelte/elements";
	import { dialogLook, lookAttrs } from "./dialog-look";
	import { footerChipFit } from "./dialog-keys";

	let {
		ref = $bindable(null),
		class: className,
		children,
		showCloseButton = false,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
		/** Adds a Close button at the end of the footer. */
		showCloseButton?: boolean;
	} = $props();

	// Parasol UI: look="parasol" draws the footer from the [data-parasol-dialog] tokens (no band, no line).
	const look = dialogLook();
	const parasolLook = $derived(look().look !== "kit"); // "parasol" or "surface": drop the kit classes
</script>

<!-- Parasol UI: upstream stacks the buttons below the sm: breakpoint (640px), which is every popup
	(401px) and side panel. The buttons stay on one row: footerChipFit hides the key chips
	(Cancel's first) when they would push a button to a second row, and only then wraps. -->
<div
	bind:this={ref}
	data-slot="dialog-footer"
	{...lookAttrs(look())}
	{@attach footerChipFit()}
	class={parasolLook ?
		className
	:	cn("bg-muted/50 -mx-4 -mb-4 rounded-b-xl border-t p-4 flex flex-row flex-wrap items-center justify-end gap-2", className)}
	{...restProps}
>
	{@render children?.()}
	{#if showCloseButton}
		<DialogPrimitive.Close>
			{#snippet child({ props })}
				<Button variant="outline" {...props}>Close</Button>
			{/snippet}
		</DialogPrimitive.Close>
	{/if}
</div>

<style>
	/*
	 * Dialog key chips (design rule 18): Dialog.Cancel shows esc, Dialog.Action ↵ or ⌘ ↵. The chip
	 * takes its button's text colour, on a tint of it, so it reads on a ghost, primary or
	 * destructive button alike. The footer stays on one row: footerChipFit (dialog-keys.ts) sets
	 * data-dialog-chips to hide Cancel's chip, then every chip, before it lets the row wrap.
	 * (Not in kit.css: the token bridge only styles [data-slot] elements themselves.)
	 */
	:global([data-slot='button'] .parasol-dialog-chip) {
		--parasol-kbd-bg: color-mix(in srgb, currentColor 14%, transparent);
		--parasol-kbd-fg: color-mix(in srgb, currentColor 85%, transparent);
		margin-inline-start: 2px;
		margin-inline-end: -2px;
	}
	:global([data-slot='dialog-footer'][data-dialog-chips]:not([data-dialog-chips='wrap'])) {
		flex-wrap: nowrap;
	}
	:global([data-slot='dialog-footer'][data-dialog-chips='wrap']) {
		flex-wrap: wrap;
	}
	:global([data-slot='dialog-footer'][data-dialog-chips='primary'] [data-dialog-chip='cancel']),
	:global([data-slot='dialog-footer']:is([data-dialog-chips='none'], [data-dialog-chips='wrap']) [data-dialog-chip]) {
		display: none;
	}
</style>
