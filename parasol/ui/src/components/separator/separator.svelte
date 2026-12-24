<script lang="ts">
	import { Separator as SeparatorPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		"data-slot": dataSlot = "separator",
		variant = "default",
		...restProps
	}: SeparatorPrimitive.RootProps & {
		/**
		 * `rail`: a divider between groups of icon buttons (a sidebar rail, a toolbar), design rule 44.
		 * Horizontal, it is inset by one icon-column margin and sits centered in the gap its container
		 * gives (equal space above and below). Vertical, it keeps a margin of 0.375rem above and below
		 * and 0.25rem beside it, centered on the buttons.
		 */
		variant?: "default" | "rail";
	} = $props();
</script>

<SeparatorPrimitive.Root
	bind:ref
	data-slot={dataSlot}
	data-variant={variant}
	class={cn(
		"shrink-0 bg-border-subtle data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch",
		variant === "rail" &&
			"data-horizontal:mx-2 data-horizontal:w-auto data-vertical:mx-1 data-vertical:my-1.5",
		className
	)}
	{...restProps}
/>
