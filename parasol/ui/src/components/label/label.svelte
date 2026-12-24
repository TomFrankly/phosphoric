<script lang="ts">
	import { Label as LabelPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		look = "kit",
		...restProps
	}: LabelPrimitive.RootProps & {
		/** Parasol UI: "parasol" drops the kit's classes and uses `class` as given (TextInput). */
		look?: "kit" | "parasol";
	} = $props();
</script>

<LabelPrimitive.Root
	bind:ref
	data-slot="label"
	class={look === "parasol" ? className : cn(
		"gap-2 text-body leading-none font-medium group-data-[disabled=true]:opacity-50 peer-disabled:opacity-50 flex items-center select-none group-data-[disabled=true]:pointer-events-none peer-disabled:cursor-not-allowed",
		className
	)}
	{...restProps}
/>
