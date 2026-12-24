<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { RadioGroup as RadioGroupPrimitive } from "bits-ui";
	import { cn, type WithoutChild } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		bare = false,
		children: itemChildren,
		...restProps
	}: WithoutChild<RadioGroupPrimitive.ItemProps> & {
		/**
		 * Draws no radio dot. The item is only the radio semantics (role, roving focus, arrow keys,
		 * aria-checked; focus is an outline, so a chosen item's own shadow can't hide it) around your
		 * own children and classes: the Reader's chips, the speed pills, SpotPicker's spots, the color swatches.
		 */
		bare?: boolean;
	} = $props();
</script>

{#if bare}
	<RadioGroupPrimitive.Item
		bind:ref
		data-slot="radio-group-item"
		data-bare=""
		class={cn("parasol-focus disabled:cursor-not-allowed disabled:opacity-50", className)}
		{...restProps}
		children={itemChildren}
	/>
{:else}
	<RadioGroupPrimitive.Item
		bind:ref
		data-slot="radio-group-item"
		class={cn(
			"border-control-border dark:bg-input/30 data-checked:bg-primary data-checked:text-primary-foreground dark:data-checked:bg-primary data-checked:border-primary aria-invalid:aria-checked:border-primary aria-invalid:border-destructive parasol-focus aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 dark:aria-invalid:border-destructive/50 flex size-4 rounded-full aria-invalid:ring-3 group/radio-group-item peer relative aspect-square shrink-0 border after:absolute after:-inset-x-3 after:-inset-y-2 disabled:cursor-not-allowed disabled:opacity-50",
			className
		)}
		{...restProps}
	>
		{#snippet children({ checked })}
			<div data-slot="radio-group-indicator" class="flex size-4 items-center justify-center">
				{#if checked}
					<ParasolIcon name="lucide:circle" class="bg-primary-foreground absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" />
				{/if}
			</div>
		{/snippet}
	</RadioGroupPrimitive.Item>
{/if}
