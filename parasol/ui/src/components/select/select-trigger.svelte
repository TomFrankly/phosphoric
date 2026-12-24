<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { Select as SelectPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";
	import { selectIds } from "./ids.svelte.js";
	import { selectTriggerClass } from "./trigger.variants.js";

	let {
		ref = $bindable(null),
		class: className,
		children,
		child,
		size = "default",
		look = "kit",
		...restProps
	}: SelectPrimitive.TriggerProps & {
		/** The trigger's height: 'default', or 'sm' for a shorter one. Default: 'default'. */
		size?: "sm" | "default";
		/** Parasol UI: "parasol" drops the kit's classes and chevron: the trigger is the `child` snippet's own
		 * element (a kit Button), styled by its caller (RevDropdownSelect). */
		look?: "kit" | "parasol";
	} = $props();

	// Parasol UI: a select-only combobox (APG): Bits UI's trigger is a plain button carrying
	// aria-activedescendant, which a button can't have, and its name hides the value it shows.
	const ids = selectIds();
	$effect.pre(() => {
		if (ids && restProps.id) ids.trigger = restProps.id;
	});
	const link = $derived({
		role: "combobox" as const,
		id: restProps.id ?? ids?.trigger,
		"aria-controls": ids?.open() ? ids.content : undefined,
	});
</script>

{#if look === "parasol"}
	<SelectPrimitive.Trigger
		bind:ref
		data-slot="select-trigger"
		{...link}
		class={className}
		{child}
		{...restProps}
	>
		{@render children?.()}
	</SelectPrimitive.Trigger>
{:else}
<SelectPrimitive.Trigger
	bind:ref
	data-slot="select-trigger"
	{...link}
	data-size={size}
	class={cn(selectTriggerClass, className)}
	{...restProps}
>
	{@render children?.()}
	<ParasolIcon name="lucide:chevron-down" class="text-muted-foreground size-4 pointer-events-none" />
</SelectPrimitive.Trigger>
{/if}
