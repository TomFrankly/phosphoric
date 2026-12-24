<script lang="ts">
	import { tabsListVariants, type TabsListVariant } from "./tabs-list.variants.js";
	import { Tabs as TabsPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";
	import { flourishOn } from "../../flourish/flag.svelte";
	import { slidePill, TABS_PILL } from "../toggle-group/slide";

	let {
		ref = $bindable(null),
		variant = "default",
		class: className,
		look = "kit",
		...restProps
	}: TabsPrimitive.ListProps & {
		/** 'default' marks the chosen tab with its own fill; 'line' with an underline. Default: 'default'. */
		variant?: TabsListVariant;
		/** Parasol UI: "parasol" drops the kit classes and uses `class` as given (parasolTabsListVariants). */
		look?: "kit" | "parasol";
	} = $props();

	// Parasol UI: tabs that change width when chosen (a `[data-tab-label]` open only on the chosen tab) move
	// as one motion, and under the `sliding-tabs` flourish a pill slides to the choice (slide.ts).
	$effect(() => {
		if (!ref) return;
		return slidePill(ref, TABS_PILL, { pill: flourishOn("sliding-tabs") });
	});
</script>

<TabsPrimitive.List
	bind:ref
	data-slot="tabs-list"
	data-variant={variant}
	class={look === "parasol" ? className : cn(tabsListVariants({ variant }), className)}
	{...restProps}
/>
