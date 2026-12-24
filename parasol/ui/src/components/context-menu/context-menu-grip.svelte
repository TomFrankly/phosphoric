<!--
  A button that opens the ContextMenu under itself: a block's ⠿ grip or a row's ⋯. Click, ↵,
  Space, ↓, ⇧F10 or the ContextMenu key open it (the keys put focus on the first row); focus comes
  back here when it closes. `label` is its accessible name and its tooltip (rule 23).
-->
<script lang="ts">
	import type { HTMLButtonAttributes } from "svelte/elements";
	import ParasolIcon from "../../icon.svelte";
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";
	import { cn } from "../../utils.js";
	import { getContextMenu, isContextMenuKey } from "./context-menu-state.svelte.js";

	let {
		ref = $bindable(null),
		label,
		icon = "lucide:grip-vertical",
		value,
		disabled = false,
		class: className,
		onclick,
		onkeydown,
		...restProps
	}: Omit<HTMLButtonAttributes, "children" | "value"> & {
		/** The button element. Bindable. */
		ref?: HTMLButtonElement | null;
		/** Its accessible name and tooltip: "Block menu", "Row actions". */
		label: string;
		/** `lucide:grip-vertical` (a block's grip) or `lucide:ellipsis` (a row's ⋯). */
		icon?: string;
		/** What the menu is opened for: the Root's `value` while it's open. */
		value?: unknown;
	} = $props();

	const menu = getContextMenu();
	const mine = $derived(menu.open && menu.opener === ref && !!ref);
	// The keyboard's press (↵, Space) also fires a click: the key opened it, the click is skipped.
	let byKey = false;

	function show(keyboard: boolean) {
		if (!ref) return;
		if (mine) return menu.close();
		menu.show({ at: ref, value, keyboard, returnTo: ref, opener: ref });
	}
</script>

<button
	bind:this={ref}
	type="button"
	data-slot="context-menu-grip"
	aria-label={label}
	aria-haspopup="menu"
	aria-expanded={mine}
	aria-controls={mine ? menu.contentId : undefined}
	data-state={mine ? "open" : "closed"}
	style="pointer-events: auto"
	{disabled}
	class={cn(
		"parasol-focus inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-(--parasol-radius-6) text-subtle-foreground transition-colors duration-(--parasol-duration-fast) hover:bg-(--parasol-tint-hover) hover:text-foreground aria-expanded:bg-(--parasol-tint-active) aria-expanded:text-foreground disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:pointer-events-none",
		className
	)}
	{@attach shellTooltip(label)}
	onkeydown={(event) => {
		onkeydown?.(event);
		if (event.defaultPrevented || disabled) return;
		if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown" || isContextMenuKey(event)) {
			event.preventDefault();
			byKey = true;
			setTimeout(() => (byKey = false));
			show(true);
		}
	}}
	onclick={(event) => {
		onclick?.(event);
		if (event.defaultPrevented || byKey) return;
		show(event.detail === 0);
	}}
	oncontextmenu={(event) => {
		// A right-click on the grip opens the same menu, under the grip.
		if (disabled) return;
		event.preventDefault();
		event.stopPropagation();
		if (!mine) show(false);
	}}
	{...restProps}
>
	<ParasolIcon name={icon} />
</button>
