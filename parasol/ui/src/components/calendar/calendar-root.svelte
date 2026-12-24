<script lang="ts">
	// Parasol UI: a bare Bits UI Calendar root that renders the caller's children. Upstream's
	// `calendar.svelte` draws its own header, caption and months; the kit's date picker
	// draws its own header (Today / Now, month select, year field, arrows) and grid from the
	// parts in this folder, so it needs the root alone.
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		value = $bindable(),
		placeholder = $bindable(),
		class: className,
		...restProps
	}: CalendarPrimitive.RootProps = $props();
</script>

<!--
Discriminated Unions + Destructing (required for bindable) do not
get along, so we shut typescript up by casting `value` to `never`.
-->
<CalendarPrimitive.Root
	bind:value={value as never}
	bind:ref
	bind:placeholder
	data-slot="calendar"
	class={cn(className)}
	{...restProps}
/>
