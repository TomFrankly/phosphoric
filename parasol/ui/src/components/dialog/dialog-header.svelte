<script lang="ts">
	import { cn, type WithElementRef } from "../../utils.js";
	import type { HTMLAttributes } from "svelte/elements";
	import { dialogLook, lookAttrs } from "./dialog-look";

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> = $props();

	// Parasol UI: look="parasol" draws the header from the [data-parasol-dialog] tokens.
	const look = dialogLook();
	const parasolLook = $derived(look().look !== "kit"); // "parasol" or "surface": drop the kit classes
</script>

<div
	bind:this={ref}
	data-slot="dialog-header"
	{...lookAttrs(look())}
	class={parasolLook ? className : cn("gap-2 flex flex-col", className)}
	{...restProps}
>
	{@render children?.()}
</div>
