<script lang="ts">
	import { Separator } from "../separator/index.js";
	import { cn } from "../../utils.js";
	import { menuSeparatorClass } from "../menu/menu.variants.js";
	import type { Separator as SeparatorPrimitive } from "bits-ui";

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: SeparatorPrimitive.RootProps = $props();
</script>

<Separator
	bind:ref
	data-slot="select-separator"
	class={cn(menuSeparatorClass, className)}
	{...restProps}
/>
