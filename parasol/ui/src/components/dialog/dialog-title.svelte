<script lang="ts">
	import { Dialog as DialogPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";
	import { dialogLook, lookAttrs } from "./dialog-look";

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: DialogPrimitive.TitleProps = $props();

	// Parasol UI: look="parasol" draws the title from the [data-parasol-dialog] tokens.
	const look = dialogLook();
	const parasolLook = $derived(look().look !== "kit"); // "parasol" or "surface": drop the kit classes
</script>

<DialogPrimitive.Title
	bind:ref
	data-slot="dialog-title"
	{...lookAttrs(look())}
	class={parasolLook ? className : cn("text-title leading-none font-medium", className)}
	{...restProps}
/>
