<script lang="ts">
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		// Parasol UI: `look="parasol"` drops the upstream classes and uses only `class` (the date picker's look).
		look = "kit",
		...restProps
	}: CalendarPrimitive.GridRowProps & {
		/** `parasol` drops the kit classes and uses only `class` (the date picker's look). Default: 'kit'. */
		look?: "kit" | "parasol";
	} = $props();
</script>

<CalendarPrimitive.GridRow bind:ref class={look === "parasol" ? className : cn("flex", className)} {...restProps} />
