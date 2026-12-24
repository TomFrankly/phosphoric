<!--
  The ContextMenu's list: the kit DropdownMenu.Content (same look, keys, Tab and submenus) hung
  from where the menu was opened. A keyboard open puts focus on the first row; a close puts focus
  back where it was (the Grip, or what had it before a right-click), and Tab moves on from there.
-->
<script lang="ts">
	import type { ComponentProps } from "svelte";
	import Content from "../dropdown-menu/dropdown-menu-content.svelte";
	import { getMenuRoot } from "../dropdown-menu/submenu.js";
	import { focusBeside, focusWithFallback } from "../../restore-focus";
	import { getContextMenu } from "./context-menu-state.svelte.js";

	let {
		ref = $bindable(null),
		side = "bottom",
		align = "start",
		sideOffset = 2,
		onOpenAutoFocus,
		onCloseAutoFocus,
		onInteractOutside,
		...restProps
	}: Omit<ComponentProps<typeof Content>, "customAnchor"> = $props();

	const menu = getContextMenu();
	const root = getMenuRoot();
	// A point hangs the menu just past the pointer; a grip hangs it under its own edge.
	const offset = $derived(menu.anchor instanceof HTMLElement ? 4 : sideOffset);

	$effect(() => {
		menu.contentId = ref?.id || undefined;
	});

	const FIRST_ROW = "[role^='menuitem']:not([data-disabled])";
</script>

{#key menu.seq}
	<Content
		bind:ref
		data-parasol-context-menu-list=""
		customAnchor={menu.anchor}
		{side}
		{align}
		sideOffset={offset}
		onOpenAutoFocus={(event: Event) => {
			onOpenAutoFocus?.(event);
			if (event.defaultPrevented || !menu.keyboard) return;
			// Opened from the keyboard: the first row takes focus, as a menu button's ↓ does.
			event.preventDefault();
			const content = ref;
			const seq = menu.seq;
			// Not if it closed (Tab, Esc) before the frame: the row would take focus from where it went.
			requestAnimationFrame(() => {
				if (menu.open && menu.seq === seq) content?.querySelector<HTMLElement>(FIRST_ROW)?.focus();
			});
		}}
		onCloseAutoFocus={(event: Event) => {
			onCloseAutoFocus?.(event);
			if (event.defaultPrevented) return;
			event.preventDefault();
			const tabbed = root?.tabbed;
			if (root) root.tabbed = null;
			const back = menu.returnTo;
			// Tab or ⇧Tab closed it: move on from where it was opened, as Tab would.
			if (tabbed && back && focusBeside(back, tabbed.back, ref)) return;
			// A row that put focus somewhere on purpose (Rename's field, an editor) keeps it there.
			// Focus on a row of a submenu is still in the menu: submenus are portaled outside `ref`,
			// so they are found by their surface (issue #30: a pick there left focus on <body>).
			const now = document.activeElement;
			const inMenu = (el: HTMLElement) => ref?.contains(el) || !!el.closest("[data-parasol-menu]");
			if (now instanceof HTMLElement && now !== document.body && now.isConnected && !inMenu(now)) return;
			if (back?.isConnected) focusWithFallback(back);
		}}
		onInteractOutside={(event: PointerEvent) => {
			onInteractOutside?.(event);
			// A press on the Grip that opened it: the Grip's own click closes it (else it would reopen).
			const target = event.target instanceof Node ? event.target : null;
			if (target && menu.opener?.contains(target)) event.preventDefault();
		}}
		{...restProps}
	/>
{/key}
