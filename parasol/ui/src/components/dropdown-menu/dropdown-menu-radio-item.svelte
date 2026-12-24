<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { cn, type WithoutChild } from "../../utils.js";
	import {
		menuIndicatorClass,
		menuIndicatorPadClass,
		menuActionTextClass,
		menuItemClass,
		menuInsetClass,
	} from "../menu/menu.variants.js";

	let {
		ref = $bindable(null),
		class: className,
		children: childrenProp,
		indicator = "check",
		livePreview,
		...restProps
	}: Omit<WithoutChild<DropdownMenuPrimitive.RadioItemProps>, "closeOnSelect"> & {
		/** Parasol UI: "check" (the default) shows the picked row's check; "none" leaves the indicator to the row's own content. */
		indicator?: "check" | "none";
		/**
		 * Parasol UI: picking one option finishes the task, so a pick closes the whole menu (submenu
		 * and parent) and focus goes back to the button that opened it. The one
		 * exception: a choice that previews in place while the menu stays open, to compare (a
		 * density, a paper color). Give the reason here ("the page's width changes as you pick");
		 * it's the only way to keep the menu open.
		 */
		livePreview?: string;
	} = $props();
</script>

<!-- Parasol UI: in a menu, a radio row has the same text color as its other rows (action, checkbox,
	submenu rows), so a group of choices ("Open in": Side peek, Center peek, Full page) doesn't stand
	out brighter than the rest. Select and Combobox, lists of options only, keep body text. -->
<DropdownMenuPrimitive.RadioItem
	bind:ref
	data-slot="dropdown-menu-radio-item"
	data-live-preview={livePreview ? "" : undefined}
	class={cn(
		menuItemClass,
		menuActionTextClass,
		indicator === "check" && menuIndicatorPadClass,
		menuInsetClass,
		className
	)}
	{...restProps}
	closeOnSelect={!livePreview}
>
	{#snippet children({ checked })}
		{#if indicator === "check"}
			<span class={menuIndicatorClass} data-slot="dropdown-menu-radio-item-indicator">
				<!-- The current choice is a check, as in macOS and Notion menus and the kit Select. -->
				{#if checked}
					<ParasolIcon name="lucide:check" />
				{/if}
			</span>
		{/if}
		{@render childrenProp?.({ checked })}
	{/snippet}
</DropdownMenuPrimitive.RadioItem>
