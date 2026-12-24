<script lang="ts">
	import { Tabs as TabsPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		value = $bindable(""),
		class: className,
		look = "kit",
		...restProps
	}: TabsPrimitive.RootProps & {
		/** Parasol UI: "parasol" drops the kit classes and uses `class` as given (see tabs-list.variants.ts). */
		look?: "kit" | "parasol";
	} = $props();

	// Parasol UI: --parasol-tabs-inset is the side padding of every tab (both list variants) and of a
	// horizontal panel (tabs-content.svelte), so the first tab's label and the panel's text start at
	// one edge (polish audit 17).
</script>

<TabsPrimitive.Root
	bind:ref
	bind:value
	data-slot="tabs"
	class={look === "parasol" ? className : cn("gap-2 group/tabs flex data-horizontal:flex-col [--parasol-tabs-inset:--spacing(2)]", className)}
	{...restProps}
/>
