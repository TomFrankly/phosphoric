<script lang="ts">
	import { Dialog as DialogPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";
	import { dialogLook, lookAttrs } from "./dialog-look";

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: DialogPrimitive.DescriptionProps = $props();

	// Parasol UI: look="parasol" draws the message from the [data-parasol-dialog] tokens.
	const look = dialogLook();
	const parasolLook = $derived(look().look !== "kit"); // "parasol" or "surface": drop the kit classes
</script>

<DialogPrimitive.Description
	bind:ref
	data-slot="dialog-description"
	{...lookAttrs(look())}
	class={parasolLook ?
		className
	:	cn("text-muted-foreground *:[a]:hover:text-foreground text-body *:[a]:underline *:[a]:underline-offset-3", className)}
	{...restProps}
/>
