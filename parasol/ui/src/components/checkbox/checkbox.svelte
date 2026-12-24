<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { Checkbox as CheckboxPrimitive } from "bits-ui";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import { popCheck } from "../../motion/squish.js";

	let {
		ref = $bindable(null),
		checked = $bindable(false),
		indeterminate = $bindable(false),
		class: className,
		...restProps
	}: WithoutChildrenOrChild<CheckboxPrimitive.RootProps> = $props();

	// Parasol UI: a theme's jelly (--parasol-tact-squish) when it is ticked; never on first paint.
	let was: boolean | undefined;
	$effect(() => {
		const now = checked || indeterminate;
		if (was === false && now) popCheck(ref);
		was = now;
	});
</script>

<!-- Parasol UI: an unchecked box's edge is --control-border (3:1 on every surface), not --input. A
	mixed box (indeterminate, "some are ticked") is filled like a ticked one, with a dash for the check,
	as macOS and Material draw it: it is partly on, not off. -->
<CheckboxPrimitive.Root
	bind:ref
	data-slot="checkbox"
	class={cn(
		"border-control-border dark:bg-input/30 data-checked:bg-primary data-checked:text-primary-foreground dark:data-checked:bg-primary data-checked:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground dark:data-indeterminate:bg-primary data-indeterminate:border-primary aria-invalid:aria-checked:border-primary aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 parasol-focus aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 flex size-4 items-center justify-center rounded-sm border transition-colors group-has-disabled/field:opacity-50 aria-invalid:ring-3 peer relative shrink-0 after:absolute after:-inset-x-3 after:-inset-y-2 disabled:cursor-not-allowed disabled:opacity-50",
		className
	)}
	bind:checked
	bind:indeterminate
	{...restProps}
>
	{#snippet children({ checked, indeterminate })}
		<div
			data-slot="checkbox-indicator"
			class="[&>svg]:size-3.5 grid place-content-center text-current transition-none"
		>
			{#if checked}
				<ParasolIcon name="lucide:check"  />
			{:else if indeterminate}
				<ParasolIcon name="lucide:minus"  />
			{/if}
		</div>
	{/snippet}
</CheckboxPrimitive.Root>
