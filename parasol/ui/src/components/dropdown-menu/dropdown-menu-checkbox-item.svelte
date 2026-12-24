<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import {
		menuActionTextClass,
		menuIndicatorClass,
		menuIndicatorPadClass,
		menuItemClass,
		menuRowNameClass,
		menuInsetClass,
	} from "../menu/menu.variants.js";
	import { switchThumbClass, switchTrackClass } from "../switch/switch.variants.js";
	import { squishThumb } from "../../motion/squish.js";
	import type { Snippet } from "svelte";

	let {
		ref = $bindable(null),
		checked = $bindable(false),
		indeterminate = $bindable(false),
		class: className,
		children: childrenProp,
		indicator = "check",
		...restProps
	}: Omit<WithoutChildrenOrChild<DropdownMenuPrimitive.CheckboxItemProps>, "closeOnSelect"> & {
		/** The row's name and anything after it. */
		children?: Snippet;
		/**
		 * Parasol UI: "check" (the default) shows a check mark when on. "switch" is for an independent
		 * on/off setting (Notion's "Small text"): the kit Switch after the name, showing off as
		 * well as on. "none" leaves the indicator to the row's own content.
		 */
		indicator?: "check" | "switch" | "none";
	} = $props();

	// Parasol UI: the switch row's thumb gets the Switch's jelly when it flips; never on first paint.
	let thumb = $state<HTMLElement | null>(null);
	let was: boolean | undefined;
	$effect(() => {
		const now = checked;
		if (indicator === "switch" && was !== undefined && now !== was) squishThumb(thumb);
		was = now;
	});
</script>

<!-- Parasol UI: a checkbox or switch row keeps the menu open, since people flip several at a time;
	a radio row closes it. -->
<DropdownMenuPrimitive.CheckboxItem
	bind:ref
	bind:checked
	bind:indeterminate
	data-slot="dropdown-menu-checkbox-item"
	data-indicator={indicator}
	class={cn(
		menuItemClass,
		menuActionTextClass,
		indicator === "check" && menuIndicatorPadClass,
		menuInsetClass,
		className
	)}
	{...restProps}
	closeOnSelect={false}
>
	{#snippet children({ checked, indeterminate })}
		{#if indicator === "check"}
			<span class={menuIndicatorClass} data-slot="dropdown-menu-checkbox-item-indicator">
				{#if indeterminate}
					<ParasolIcon name="lucide:minus" />
				{:else if checked}
					<ParasolIcon name="lucide:check" />
				{/if}
			</span>
		{/if}
		{#if indicator === "switch"}
			<span class={menuRowNameClass} data-slot="dropdown-menu-item-label">{@render childrenProp?.()}</span>
			<!-- Parasol UI: a picture of the state, not a control: the row is the menuitemcheckbox (its
			     aria-checked says on or off) and takes the click and the keys, so the switch is no
			     button, takes no focus, is hidden from screen readers and lets the pointer through. -->
			<span
				data-slot="switch"
				aria-hidden="true"
				data-state={checked ? "checked" : "unchecked"}
				data-checked={checked ? "" : undefined}
				data-unchecked={checked ? undefined : ""}
				class={cn(switchTrackClass, "pointer-events-none")}
			>
				<span
					bind:this={thumb}
					data-slot="switch-thumb"
					data-state={checked ? "checked" : "unchecked"}
					data-checked={checked ? "" : undefined}
					data-unchecked={checked ? undefined : ""}
					class={switchThumbClass}
				></span>
			</span>
		{:else}
			{@render childrenProp?.()}
		{/if}
	{/snippet}
</DropdownMenuPrimitive.CheckboxItem>
