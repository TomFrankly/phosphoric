<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { popupBoundary } from "../../portal.js";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import { blockBehindMenu, onlyOwnPresses } from "../../openMenu.js";
	import { paperMenu } from "../../paper-menus";
	import { pointerIntent } from "../../pointer-intent";
	import { type MenuWidthProps, menuBelowMaxWidthClass, menuMaxWidthClass, menuMotionClass, menuSurfaceClass, menuWideMaxWidthClass } from "../menu/menu.variants.js";
	import DropdownMenuPortal from "./dropdown-menu-portal.svelte";
	import { SUBMENU_SCRIM_ATTR, getSubmenu, pointOnMenu, submenuPlacement } from "./submenu.js";
	import { inSheetRoom, phoneSheet, rowName } from "../../phone-sheet";
	import type { ComponentProps } from "svelte";

	let {
		ref = $bindable(null),
		class: className,
		align = "start",
		alignOffset = -5,
		side = "right",
		sideOffset = 0,
		collisionPadding = 8,
		portalProps,
		onkeydown,
		onEscapeKeydown,
		onInteractOutside,
		wide = false,
		...restProps
	}: DropdownMenuPrimitive.SubContentProps & {
		/** Props passed to the portal the submenu renders into. */
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof DropdownMenuPortal>>;
	} & MenuWidthProps = $props();
	// Inside a DesktopShell, flip and shift against the shell, not only the window.
	const shellBoundary = popupBoundary();

	const submenu = getSubmenu();
	$effect(() => {
		if (!submenu) return;
		submenu.content = ref;
		// A panel that was replaced (submenu.ts) gets its own transition back for the next open.
		if (ref) ref.style.transition = "";
	});
	/**
	 * Beside its row when it fits on either side, else down from its row, over the menu,
	 * end-aligned (submenuPlacement): measured each time it opens, at its own width.
	 */
	let below = $state(false);
	$effect(() => {
		const panel = ref;
		const row = submenu?.trigger;
		if (!panel || !row) return void (below = false);
		const pad = typeof collisionPadding === "number" ? collisionPadding : 8;
		// The room is the window's, or the part of a shell's box that is in the window.
		const box = shellBoundary()?.getBoundingClientRect();
		const start = Math.max(0, box?.left ?? 0);
		const end = Math.min(window.innerWidth, box?.right ?? Infinity);
		below = submenuPlacement(row.getBoundingClientRect(), panel.offsetWidth, end, pad, start) === "below";
	});

	const isScrim = (target: EventTarget | null) =>
		target instanceof Element && target.hasAttribute(SUBMENU_SCRIM_ATTR);

	/**
	 * The scrim's listeners, native (not Svelte's delegated ones, which run only once the event
	 * has bubbled to the root): the press is swallowed (no focus change, no text selection, no
	 * listener above it), and the click closes the submenu, and the menu too when outside it.
	 */
	function scrim(el: HTMLElement) {
		const swallow = (event: Event) => {
			event.preventDefault();
			event.stopPropagation();
		};
		const dismiss = (event: MouseEvent) => {
			swallow(event);
			if (!submenu) return;
			const onMenu = pointOnMenu(el, event.clientX, event.clientY);
			submenu.close({ focusTrigger: onMenu });
			if (!onMenu) submenu.root?.close();
		};
		const presses = ["pointerdown", "mousedown", "pointerup", "mouseup", "touchstart", "dblclick"];
		for (const type of presses) el.addEventListener(type, swallow);
		el.addEventListener("click", dismiss);
		el.addEventListener("contextmenu", dismiss);
		return () => {
			for (const type of presses) el.removeEventListener(type, swallow);
			el.removeEventListener("click", dismiss);
			el.removeEventListener("contextmenu", dismiss);
		};
	}
</script>

<!-- Parasol UI: same list look as the menu (menu.variants.ts). alignOffset lines the submenu's first
	item up with its trigger (list padding + edge). A submenu's floating vars are bits' `menu`
	ones (--bits-menu-content-*), not the dropdown's: it's portaled outside the menu, so the
	dropdown's vars don't reach it, and a max-height on them did nothing.
	Placement: beside its row when it fits on either side, else down from its row over
	the menu, end-aligned (a narrow window); it keeps its own width, shrinking only to the room
	Floating UI reports, and grows as tall as the room. `collisionPadding` keeps it clear of an
	app's fixed bars: `{ top: toolbar + 8, bottom: status bar + 8 }`.
	The scrim under an open submenu (submenu.ts) covers the page but not the menus, which sit one
	step above it: the pointer still hovers the menu's other rows (moving to another row closes
	the submenu or opens that row's), and a click outside every menu lands on the scrim, closes
	them all and goes no further. -->
<DropdownMenuPortal {...portalProps}>
	{#if submenu?.open}
		<div
			aria-hidden="true"
			class="pointer-events-auto fixed inset-0 z-[calc(var(--parasol-z-menu,70)-1)]"
			data-parasol-menu-scrim=""
			{...{ [SUBMENU_SCRIM_ATTR]: "" }}
			{@attach scrim}
		></div>
	{/if}
	<DropdownMenuPrimitive.SubContent
		bind:ref
		data-slot="dropdown-menu-sub-content"
		collisionBoundary={shellBoundary()}
		data-parasol-menu=""
		side={below ? "bottom" : side}
		sideOffset={below ? 2 : sideOffset}
		align={below ? "end" : align}
		alignOffset={below ? 0 : alignOffset}
		{collisionPadding}
		data-placement={below ? "below" : undefined}
		escapeKeydownBehavior="close"
		interactOutsideBehavior="close"
		class={cn(
			menuMotionClass,
			wide ? menuWideMaxWidthClass : below ? menuBelowMaxWidthClass : menuMaxWidthClass,
			"z-[var(--parasol-z-menu,70)] min-w-[96px] [&>p]:[contain:inline-size] max-h-[calc(var(--bits-menu-content-available-height)/var(--parasol-ui-scale,1))] origin-(--bits-menu-content-transform-origin) overflow-x-hidden overflow-y-auto",
			menuSurfaceClass,
			className
		)}
		{@attach blockBehindMenu}
		{@attach onlyOwnPresses}
		{@attach pointerIntent()}
		{@attach paperMenu()}
		{@attach phoneSheet({ close: () => submenu?.root?.close(), back: () => submenu?.close({ focusTrigger: true }), title: () => rowName(submenu?.trigger) })}
		onkeydown={(event: KeyboardEvent & { currentTarget: EventTarget & HTMLDivElement }) => {
			// A key in the submenu (←, Escape, Tab) may close it.
			submenu?.permit();
			onkeydown?.(event);
			// Tab closes every menu and moves on from the menu's trigger, as it does in the menu.
			if (!event.defaultPrevented && event.key === "Tab" && submenu?.root) {
				event.preventDefault();
				const menu = submenu.trigger?.closest<HTMLElement>("[data-slot='dropdown-menu-content']");
				menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: event.shiftKey, bubbles: true, cancelable: true }));
			}
		}}
		onEscapeKeydown={(event: KeyboardEvent) => {
			onEscapeKeydown?.(event);
			if (event.defaultPrevented) return;
			submenu?.permit();
			// Back to the submenu's row, so the keys work in the menu again.
			setTimeout(() => submenu?.trigger?.focus({ preventScroll: true }));
		}}
		onInteractOutside={(event: PointerEvent) => {
			onInteractOutside?.(event);
			if (event.defaultPrevented) return;
			// The scrim's own click closes the submenu (dismiss), after the press. A click on the
			// submenu's own row (hover opened it first) keeps it open.
			const onRow = event.target instanceof Node && !!submenu?.trigger?.contains(event.target);
			if (isScrim(event.target) || onRow) event.preventDefault();
			else submenu?.permit();
			// On a phone a submenu is a page of its menu's sheet: a tap beside the sheet closes both.
			if (inSheetRoom(event.target)) submenu?.root?.close();
		}}
		{...restProps}
	/>
</DropdownMenuPortal>
