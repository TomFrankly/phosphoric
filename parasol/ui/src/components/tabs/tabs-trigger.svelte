<script lang="ts">
	import { Tabs as TabsPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		look = "kit",
		...restProps
	}: TabsPrimitive.TriggerProps & {
		/** Parasol UI: "parasol" drops the kit classes and uses `class` as given (parasolTabsTriggerVariants). */
		look?: "kit" | "parasol";
	} = $props();

	const kitClasses = "gap-1.5 rounded-md px-(--parasol-tabs-inset) py-0.5 text-body font-medium group-data-[variant=line]/tabs-list:data-active:shadow-none [&_svg:not([class*='size-'])]:size-4 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 relative inline-flex h-[calc(100%_-_1px)] flex-1 items-center justify-center whitespace-nowrap text-muted-foreground transition duration-(--parasol-duration-fast) group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-foreground parasol-focus-inset disabled:pointer-events-none disabled:opacity-50 dark:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0";
</script>

<TabsPrimitive.Trigger
	bind:ref
	data-slot="tabs-trigger"
	class={look === "parasol" ? className : cn(
		kitClasses,
		"group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent dark:group-data-[variant=line]/tabs-list:data-active:border-transparent dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent",
		// Parasol UI: the chosen tab is a fill of its own on no track, the others the hover fill, with the
		// desktop SegmentedControl's padding and type, so every switcher looks the same (rule 82's tints).
		"group-data-[variant=default]/tabs-list:h-full group-data-[variant=default]/tabs-list:text-label group-data-[variant=default]/tabs-list:hover:not-data-active:bg-(--parasol-tint-hover) group-data-[variant=default]/tabs-list:data-active:bg-(--parasol-tint-active) data-active:text-foreground dark:hover:text-foreground",
		"after:absolute after:bg-foreground after:opacity-0 after:transition-opacity group-data-horizontal/tabs:after:inset-x-0 group-data-horizontal/tabs:after:bottom-[-4px] group-data-horizontal/tabs:after:h-0.5 group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-[3px] group-data-vertical/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:data-active:after:opacity-100",
		className
	)}
	{...restProps}
/>
