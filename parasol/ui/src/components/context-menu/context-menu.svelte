<!--
  The kit ContextMenu's root: one menu for an area, opened by its Triggers (right-click, long
  press, ⇧F10) and Grips (a ⠿ or ⋯ button). The menu itself is the kit DropdownMenu, so its rows,
  submenus (rule 15), keys and look are the same as every other menu's.
-->
<script lang="ts">
	import type { Snippet } from "svelte";
	import Root from "../dropdown-menu/dropdown-menu.svelte";
	import { ContextMenuState, setContextMenu } from "./context-menu-state.svelte.js";

	let {
		open = $bindable(false),
		value = $bindable(),
		onOpenChange,
		children,
	}: {
		/** Whether the menu is open (read it; open it with a Trigger or a Grip). */
		open?: boolean;
		/** What the menu was opened for: the `value` of the Trigger or Grip that opened it. */
		value?: unknown;
		/** Called when the menu opens or closes, with its new state and what it was opened for. */
		onOpenChange?: (open: boolean, value: unknown) => void;
		/** The menu's Triggers, Grips and Content. */
		children?: Snippet;
	} = $props();

	const menu = setContextMenu(
		new ContextMenuState((next, v) => {
			open = next;
			value = v;
			onOpenChange?.(next, v);
		})
	);

	// Closing from outside (open = false) closes the menu too.
	$effect(() => {
		if (!open && menu.open) menu.close();
	});
</script>

<Root bind:open={() => menu.open, (next) => (next ? undefined : menu.close())}>
	{@render children?.()}
</Root>
