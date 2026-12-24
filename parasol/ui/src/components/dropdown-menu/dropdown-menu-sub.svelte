<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { untrack } from "svelte";
	import { SubmenuControl, getMenuRoot, setSubmenu } from "./submenu.js";

	let {
		open = $bindable(false),
		onOpenChange,
		...restProps
	}: DropdownMenuPrimitive.SubProps = $props();

	// Parasol UI: the submenu owns its open state, so hovering away never closes it (submenu.ts).
	const root = getMenuRoot();
	const control = new SubmenuControl(
		() => open,
		(next) => {
			open = next;
			onOpenChange?.(next);
		},
		root
	);
	setSubmenu(control);

	// The menu closing (an item picked, Tab, a click outside) closes its submenus.
	$effect(() => {
		if (root && !root.open) untrack(() => control.close());
	});
</script>

<DropdownMenuPrimitive.Sub bind:open={() => open, (next) => control.request(next)} {...restProps} />
