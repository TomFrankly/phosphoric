<script lang="ts">
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";
	import ParasolIcon from "../../icon.svelte";
	import { Select as SelectPrimitive } from "bits-ui";
	import { cn, type WithoutChild } from "../../utils.js";
	import {
		menuIndicatorClass,
		menuIndicatorPadClass,
		menuItemClass,
		menuOptionTextClass,
	} from "../menu/menu.variants.js";

	let {
		ref = $bindable(null),
		class: className,
		value,
		label,
		description,
		children: childrenProp,
		...restProps
	}: WithoutChild<SelectPrimitive.ItemProps> & {
		/**
		 * A second, muted line under the label: what the choice does, or why it can't be chosen now
		 * ("Add an API key in Settings"). A disabled item dims as a whole, label and description
		 * together, so the description is never darker than its own label.
		 */
		description?: string;
	} = $props();
</script>

<!-- Parasol UI: the shared menu row (menu.variants.ts); the check sits in the indicator slot. -->
<SelectPrimitive.Item
	bind:ref
	{value}
	{label}
	data-slot="select-item"
	aria-disabled={restProps.disabled ? "true" : undefined}
	class={cn(
		menuItemClass,
		menuOptionTextClass,
		menuIndicatorPadClass,
		"*:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-(--parasol-menu-item-gap)",
		description && "h-auto",
		className
	)}
	{...restProps}
>
	{#snippet children({ selected, highlighted })}
		<span class={menuIndicatorClass}>
			{#if selected}
				<ParasolIcon name="lucide:check" class="pointer-events-none" />
			{/if}
		</span>
		{#if description}
			<span class="flex min-w-0 flex-1 flex-col !items-start">
				<span class="flex min-w-0 gap-(--parasol-menu-item-gap) whitespace-nowrap">
					{#if childrenProp}
						{@render childrenProp({ selected, highlighted })}
					{:else}
						<span class="min-w-0 truncate" data-slot="menu-item-text" {@attach shellTooltip({ text: label || value, truncated: true })}>{label || value}</span>
					{/if}
				</span>
				<span class="text-label text-muted-foreground" data-slot="select-item-description">{description}</span>
			</span>
		{:else}
			<span class="flex min-w-0 flex-1 gap-(--parasol-menu-item-gap) whitespace-nowrap">
				{#if childrenProp}
					{@render childrenProp({ selected, highlighted })}
				{:else}
					<span class="min-w-0 truncate" data-slot="menu-item-text" {@attach shellTooltip({ text: label || value, truncated: true })}>{label || value}</span>
				{/if}
			</span>
		{/if}
	{/snippet}
</SelectPrimitive.Item>
