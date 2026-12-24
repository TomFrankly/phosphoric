<script lang="ts">
	import { toggleVariants, type ToggleVariant, type ToggleSize } from "./toggle.variants.js";
	import { Toggle as TogglePrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		pressed = $bindable(false),
		class: className,
		size = "default",
		variant = "default",
		...restProps
	}: TogglePrimitive.RootProps & {
		/** 'default' has no edge; 'outline' has a border. Default: 'default'. */
		variant?: ToggleVariant;
		/** The toggle's height: 'sm', 'default' or 'lg'. Default: 'default'. */
		size?: ToggleSize;
	} = $props();
</script>

<TogglePrimitive.Root
	bind:ref
	bind:pressed
	data-slot="toggle"
	class={cn(toggleVariants({ variant, size }), className)}
	{...restProps}
/>
