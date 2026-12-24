<script lang="ts">
	import { ScrollArea as ScrollAreaPrimitive } from "bits-ui";
	import { cn, type WithoutChild } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		orientation = "vertical",
		children,
		...restProps
	}: WithoutChild<ScrollAreaPrimitive.ScrollbarProps> = $props();
</script>

<ScrollAreaPrimitive.Scrollbar
	bind:ref
	data-slot="scroll-area-scrollbar"
	data-orientation={orientation}
	{orientation}
	class={cn(
		"data-horizontal:h-(--parasol-scrollbar-gutter) data-horizontal:flex-col data-vertical:h-full data-vertical:w-(--parasol-scrollbar-gutter) flex touch-none p-(--parasol-scrollbar-inset) transition-colors select-none",
		className
	)}
	{...restProps}
>
	{@render children?.()}
	<ScrollAreaPrimitive.Thumb
		data-slot="scroll-area-thumb"
		class="rounded-full relative flex-1 bg-(--parasol-tone-scrollbar-thumb) hover:bg-(--parasol-tone-scrollbar-thumb-hover)"
	/>
</ScrollAreaPrimitive.Scrollbar>
