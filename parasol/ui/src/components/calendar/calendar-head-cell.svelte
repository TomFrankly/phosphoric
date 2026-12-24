<script lang="ts">
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		// Parasol UI: `look="parasol"` drops the upstream classes and uses only `class` (the date picker's look).
		look = "kit",
		...restProps
	}: CalendarPrimitive.HeadCellProps & {
		/** `parasol` drops the kit classes and uses only `class` (the date picker's look). Default: 'kit'. */
		look?: "kit" | "parasol";
	} = $props();
</script>

<CalendarPrimitive.HeadCell
	bind:ref
	class={look === "parasol" ? className : cn(
		"text-muted-foreground w-(--cell-size) rounded-md text-label font-normal",
		className
	)}
	{...restProps}
/>
