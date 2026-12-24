<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { setMenuRoot } from "./submenu.js";

	let {
		open = $bindable(false),
		onOpenChange,
		...restProps
	}: DropdownMenuPrimitive.RootProps = $props();

	// Parasol UI: a click outside every menu, taken by an open submenu's scrim, closes the whole menu
	// (submenu.ts).
	const root = setMenuRoot({
		get open() {
			return open;
		},
		close() {
			if (!open) return;
			open = false;
			onOpenChange?.(false);
		},
		tab(back) {
			root.tabbed = { back };
			root.close();
		},
		tabbed: null,
	});
</script>

<DropdownMenuPrimitive.Root bind:open {onOpenChange} {...restProps} />
