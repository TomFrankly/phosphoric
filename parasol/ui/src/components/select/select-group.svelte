<script lang="ts">
	import { Select as SelectPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: SelectPrimitive.GroupProps = $props();
</script>

<!-- Parasol UI: no padding of its own; the list pads every item the same (the inset rule). -->
<SelectPrimitive.Group
	bind:ref
	data-slot="select-group"
	class={cn("scroll-my-1", className)}
	{...restProps}
/>
