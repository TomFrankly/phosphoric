<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";
	import { menuActionTextClass, menuDangerTextClass, menuItemClass, menuInsetClass } from "../menu/menu.variants.js";
	import { holdToConfirm as hold } from "../../hold-confirm";
	import { getMenuNumbers } from "./menu-keys.js";
	import Shortcut from "./dropdown-menu-shortcut.svelte";

	let {
		ref = $bindable(null),
		class: className,
		inset,
		variant = "default",
		holdToConfirm,
		children,
		...restProps
	}: DropdownMenuPrimitive.ItemProps & {
		/** Indents the row to line up with rows that have an icon. */
		inset?: boolean;
		/** `destructive` colors the row as a destructive action (Delete). Default: 'default'. */
		variant?: "default" | "destructive";
		/**
		 * Parasol UI: select only after the row is held for 1s (or this many ms), instead of asking in a
		 * dialog (src/hold-confirm.ts). For a destructive row: "Hold to delete".
		 */
		holdToConfirm?: boolean | number;
	} = $props();

	const holdMs = $derived(typeof holdToConfirm === "number" ? holdToConfirm : undefined);
	// Parasol UI: in a menu with `quickPick`, the number key that picks this row, drawn as its chip (rule 31).
	const numbers = getMenuNumbers();
	const key = $derived(ref ? numbers?.keys.get(ref) : undefined);
</script>

<!-- Parasol UI: the shared menu row (menu.variants.ts). Destructive rows are quiet and turn red when
	highlighted, as the app's menus did. -->
<DropdownMenuPrimitive.Item
	bind:ref
	data-slot="dropdown-menu-item"
	data-inset={inset}
	data-variant={variant}
	class={cn(
		menuItemClass,
		variant === "destructive" ? menuDangerTextClass : menuActionTextClass,
		"group/dropdown-menu-item",
		menuInsetClass,
		className
	)}
	{...restProps}
	{@attach holdToConfirm && !restProps.disabled ? hold({ ms: holdMs }) : undefined}
>
	{@render children?.()}
	{#if key}<Shortcut keys={key} data-quick-pick-key="" />{/if}
</DropdownMenuPrimitive.Item>
