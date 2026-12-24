<script lang="ts">
	import ParasolIcon from "../../icon.svelte";
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { cn } from "../../utils.js";
	import { menuActionTextClass, menuItemClass, menuRowNameClass, menuRowValueClass, menuInsetClass } from "../menu/menu.variants.js";
	import type { Snippet } from "svelte";
	import { onPhoneSheet } from "../../phone-sheet.js";
	import { SUBMENU_GRACE_MS, SUBMENU_OPENED_EVENT, getSubmenu, registerSubmenuRow, submenuOfRow, type SubmenuControl } from "./submenu.js";

	let {
		ref = $bindable(null),
		class: className,
		inset,
		children,
		value,
		openDelay,
		onpointermove,
		...restProps
	}: DropdownMenuPrimitive.SubTriggerProps & {
		/** Indents the row to line up with rows that have an icon. */
		inset?: boolean;
		/**
		 * Parasol UI: the submenu's current setting, shown muted before the chevron ("Sort by   Date ›",
		 * Notion's "Notify me   Comments ›"), so it reads without opening the submenu. Text, or a
		 * snippet for a styled value. The name shortens first; the value stays on one line.
		 */
		value?: string | Snippet;
	} = $props();

	/**
	 * On a phone's sheet a submenu is a page that slides over its menu, so it opens on a press, a tap
	 * or a key, never because a mouse rested on its row (a delay as long as a timer goes: 24 days).
	 */
	const NEVER_MS = 2 ** 31 - 1;

	// Parasol UI: the submenu returns focus here when a click outside or Escape closes it.
	const submenu = getSubmenu();
	$effect(() => {
		if (!submenu) return;
		submenu.trigger = ref;
		if (ref) return registerSubmenuRow(ref, submenu);
	});

	/**
	 * One flyout at a time: when this row's submenu opens, the menu's other open submenu
	 * closes at once instead of fading out under it after the grace.
	 */
	$effect(() => {
		const row = ref;
		const menu = row?.closest<HTMLElement>("[data-parasol-menu]");
		if (!row || !menu || !submenu) return;
		const other = (event: Event) => {
			const by = (event as CustomEvent<SubmenuControl>).detail;
			if (by !== submenu) submenu.replace(by);
		};
		menu.addEventListener(SUBMENU_OPENED_EVENT, other);
		return () => menu.removeEventListener(SUBMENU_OPENED_EVENT, other);
	});
	$effect(() => {
		if (!submenu?.open) return;
		ref?.closest<HTMLElement>("[data-parasol-menu]")?.dispatchEvent(new CustomEvent(SUBMENU_OPENED_EVENT, { detail: submenu }));
	});

	/**
	 * A submenu opens on hover (Bits UI's, after its short delay), on click, → or Enter (rule 15).
	 * The pointer resting on another row of the same menu closes it after a short grace, so the
	 * pointer can cross other rows on its way into the submenu; reaching the submenu or coming
	 * back to this row keeps it. Anywhere else (off every menu) it stays open.
	 */
	$effect(() => {
		const row = ref;
		const menu = row?.closest<HTMLElement>("[data-parasol-menu]");
		if (!row || !menu || !submenu) return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const stop = () => {
			clearTimeout(timer);
			timer = undefined;
		};
		const moved = (event: PointerEvent) => {
			const at = event.target as Element | null;
			if (!at || !submenu.open) return stop();
			if (row.contains(at) || at.closest("[data-slot='dropdown-menu-sub-content']")) return stop();
			const item = at.closest("[role^='menuitem']");
			if (!item || item.closest("[data-parasol-menu]") !== menu) return;
			// Each move starts the wait again: it closes once the pointer rests there, not while it passes.
			stop();
			// Resting on another submenu's row: that row's submenu opens, and this one goes at once
			// without its exit fade (one flyout at a time). Bits UI wouldn't open it until the
			// pointer moved again, so a pointer that stopped there saw no submenu at all.
			const next = item.matches("[data-slot='dropdown-menu-sub-trigger']:not([data-disabled])") ? submenuOfRow(item) : undefined;
			timer = setTimeout(() => {
				timer = undefined;
				if (next) {
					next.request(true);
					submenu.replace(next);
				} else submenu.close();
			}, SUBMENU_GRACE_MS);
		};
		document.addEventListener("pointermove", moved, true);
		return () => {
			stop();
			document.removeEventListener("pointermove", moved, true);
		};
	});
</script>

<!-- Parasol UI: the shared menu row; stays highlighted while its submenu is open. -->
<DropdownMenuPrimitive.SubTrigger
	bind:ref
	data-slot="dropdown-menu-sub-trigger"
	data-inset={inset}
	class={cn(
		menuItemClass,
		menuActionTextClass,
		"data-open:bg-(--parasol-tint-active) data-open:text-foreground",
		menuInsetClass,
		className
	)}
	openDelay={onPhoneSheet() ? NEVER_MS : openDelay}
	{onpointermove}
	{...restProps}
>
	{#if value !== undefined && value !== ""}
		<span class={menuRowNameClass} data-slot="dropdown-menu-item-label">{@render children?.()}</span>
		<span class={menuRowValueClass} data-slot="dropdown-menu-sub-trigger-value">{#if typeof value === "string"}{value}{:else}{@render value()}{/if}</span>
	{:else}
		{@render children?.()}
	{/if}
	<ParasolIcon name="lucide:chevron-right" class="cn-rtl-flip ml-auto" data-menu-trailing="" />
</DropdownMenuPrimitive.SubTrigger>
