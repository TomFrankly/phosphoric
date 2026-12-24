<script lang="ts">
	import { cn, type WithElementRef } from "../../utils.js";
	import { menuLabelClass, menuInsetClass } from "../menu/menu.variants.js";
	import type { HTMLAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		class: className,
		inset,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
		/** Indents the label to line up with rows that have an icon. */
		inset?: boolean;
	} = $props();
</script>

<div
	bind:this={ref}
	data-slot="dropdown-menu-label"
	data-inset={inset}
	class={cn(menuLabelClass, menuInsetClass, className)}
	{...restProps}
>
	{@render children?.()}
</div>
