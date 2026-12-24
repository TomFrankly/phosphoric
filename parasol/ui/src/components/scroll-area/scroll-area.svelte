<script lang="ts">
	import { ScrollArea as ScrollAreaPrimitive } from "bits-ui";
	import { cn, type WithoutChild } from "../../utils.js";
	import { Scrollbar } from "./index.js";
	import { scrollStop } from "../../desktop/scrollStop.js";

	let {
		ref = $bindable(null),
		viewportRef = $bindable(null),
		class: className,
		orientation = "vertical",
		scrollbarXClasses = "",
		scrollbarYClasses = "",
		children,
		...restProps
	}: WithoutChild<ScrollAreaPrimitive.RootProps> & {
		/** Which scrollbars it draws: 'vertical', 'horizontal' or 'both'. Default: 'vertical'. */
		orientation?: "vertical" | "horizontal" | "both" | undefined;
		/** Classes added to the horizontal scrollbar. */
		scrollbarXClasses?: string | undefined;
		/** Classes added to the vertical scrollbar. */
		scrollbarYClasses?: string | undefined;
		/** The scrolling viewport element. Bindable. */
		viewportRef?: HTMLElement | null;
	} = $props();

	// A keyboard can scroll it: a tab stop while it scrolls and holds nothing focusable.
	let stop = $state(false);
	$effect(() => (viewportRef ? scrollStop((on) => (stop = on))(viewportRef) : undefined));
</script>

<ScrollAreaPrimitive.Root
	bind:ref
	data-slot="scroll-area"
	class={cn("relative", className)}
	{...restProps}
>
	<ScrollAreaPrimitive.Viewport
		bind:ref={viewportRef}
		data-slot="scroll-area-viewport"
		tabindex={stop ? 0 : undefined}
		class="size-full rounded-[inherit] transition-[color,box-shadow] parasol-focus-inset"
	>
		{@render children?.()}
	</ScrollAreaPrimitive.Viewport>
	{#if orientation === "vertical" || orientation === "both"}
		<Scrollbar orientation="vertical" class={scrollbarYClasses} />
	{/if}
	{#if orientation === "horizontal" || orientation === "both"}
		<Scrollbar orientation="horizontal" class={scrollbarXClasses} />
	{/if}
	<ScrollAreaPrimitive.Corner />
</ScrollAreaPrimitive.Root>
