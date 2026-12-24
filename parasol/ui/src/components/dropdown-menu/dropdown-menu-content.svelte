<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { popupBoundary } from "../../portal.js";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import { kitRoom } from "../../kitRoom.js";
	import { paperMenu } from "../../paper-menus";
	import { blockBehindMenu, onlyOwnPresses } from "../../openMenu.js";
	import { pointerIntent } from "../../pointer-intent";
	import { type MenuWidthProps, menuMaxWidthClass, menuMotionClass, menuSurfaceClass, menuWideMaxWidthClass } from "../menu/menu.variants.js";
	import DropdownMenuPortal from "./dropdown-menu-portal.svelte";
	import { focusBeside, holdScrollAround, restoreFocusTo } from "../../restore-focus";
	import { getMenuRoot } from "./submenu.js";
	import { installFocusFit } from "../../focus-fit";
	import { tick, type ComponentProps } from "svelte";
	import { menuSearchClass } from "../menu/menu.variants.js";
	import { FILTER_FROM, filterMenuRows, menuRows, quickPickRow, quickPickRows, setMenuNumbers, typesText } from "./menu-keys.js";
	import { keepScrollGutter } from "../../scroll-gutter";
	import { phoneSheet } from "../../phone-sheet";

	let {
		ref = $bindable(null),
		sideOffset = 4,
		side = "bottom",
		align = "start",
		customAnchor,
		collisionPadding = 8,
		portalProps,
		onkeydown,
		onCloseAutoFocus,
		class: className,
		filterable = false,
		quickPick = false,
		filterPlaceholder = "Search",
		wide = false,
		children,
		...restProps
	}: DropdownMenuPrimitive.ContentProps & {
		/** Props passed to the portal the menu renders into. */
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof DropdownMenuPortal>>;
		/**
		 * Type to filter: with more than FILTER_FROM rows, typing opens a search line at the
		 * top and hides the rows it doesn't find, in place of Bits UI's jump to the next row by letter.
		 */
		filterable?: boolean;
		/** Number keys (design rule 31): in a menu of 2 to 9 fixed rows, 1–9 pick a row, each showing its number. */
		quickPick?: boolean;
		/** The search line's placeholder (rule 43): what it finds. */
		filterPlaceholder?: string;
	} & MenuWidthProps = $props();
	keepScrollGutter();
	// Inside a DesktopShell, flip and shift against the shell, not only the window.
	const shellBoundary = popupBoundary();

	// The ring follows the keyboard in a menu even in a page without DesktopShell (design rule 87):
	// it needs data-focus-source. Installing twice does nothing; it stays for the page's life.
	$effect(() => void installFocusFit());

	const root = getMenuRoot();
	/** The trigger, found while open (it points at the content with aria-controls only then). */
	let trigger: HTMLElement | null = null;

	/** What's typed into the search line (type to filter); empty, there is none. */
	let query = $state("");
	let field = $state<HTMLInputElement | null>(null);
	/** The rows a number key picks, by row, while `quickPick` (menu-keys.ts). */
	let numbered = $state.raw(new Map<HTMLElement, string>());
	setMenuNumbers({
		get keys() {
			return numbered;
		},
	});

	// A closed menu starts over: no search, rows numbered again when it opens.
	$effect(() => {
		const menu = ref;
		if (!menu) return void (query = "");
		if (!quickPick) return;
		const count = () => (numbered = query ? new Map() : quickPickRows(menu));
		count();
		const watch = new MutationObserver(count);
		watch.observe(menu, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-disabled"] });
		return () => watch.disconnect();
	});

	// Filter the rows as the search changes, back at the top of the list.
	$effect(() => {
		const menu = ref;
		const q = query;
		if (!menu || !filterable) return;
		filterMenuRows(menu, q);
		if (q) menu.scrollTop = 0;
		if (quickPick) numbered = q ? new Map() : quickPickRows(menu);
	});

	async function startFilter(text: string) {
		query = text;
		await tick();
		if (!field) await tick();
		field?.focus({ preventScroll: true });
	}
	const visible = () => (ref ? menuRows(ref).filter((row) => !row.hidden && !row.hasAttribute("data-disabled")) : []);

	/**
	 * Before Bits UI sees a key (capture): a letter starts or feeds the search, a digit picks a
	 * numbered row, and while filtering the arrows move among the rows left.
	 */
	function menuKeys(menu: HTMLElement) {
		const onKey = (event: KeyboardEvent) => {
			if (event.defaultPrevented || event.target === field) return;
			const take = () => {
				event.preventDefault();
				event.stopImmediatePropagation();
			};
			if (filterable && typesText(event) && (query || menuRows(menu).length > FILTER_FROM)) {
				take();
				void startFilter(query + event.key);
				return;
			}
			if (query && event.key === "Backspace") {
				take();
				void startFilter(query.slice(0, -1));
				return;
			}
			if (query && ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
				const rows = visible();
				if (!rows.length) return take();
				const at = rows.indexOf(document.activeElement as HTMLElement);
				const to =
					event.key === "Home" ? 0
					: event.key === "End" ? rows.length - 1
					: event.key === "ArrowDown" ? (at + 1) % rows.length
					: (at <= 0 ? rows.length : at) - 1;
				take();
				rows[to]!.focus();
				return;
			}
			if (quickPick && !query) {
				const row = quickPickRow(menu, event);
				if (!row) return;
				take();
				row.click();
			}
		};
		// Bits UI moves focus to the menu when the pointer leaves a row: while filtering it goes back
		// into the search line, so typing keeps filtering.
		const onFocusIn = (event: FocusEvent) => {
			if (query && event.target === menu) field?.focus({ preventScroll: true });
		};
		menu.addEventListener("keydown", onKey, true);
		menu.addEventListener("focusin", onFocusIn);
		return () => {
			menu.removeEventListener("keydown", onKey, true);
			menu.removeEventListener("focusin", onFocusIn);
		};
	}

	/** The search line's keys: its own, so Bits UI's typeahead and Escape never see them. */
	function fieldKeys(input: HTMLInputElement) {
		const onKey = (event: KeyboardEvent) => {
			const own = () => {
				event.preventDefault();
				event.stopPropagation();
			};
			if (event.key === "Escape") {
				own();
				query = "";
				void tick().then(() => (visible()[0] ?? ref)?.focus({ preventScroll: true }));
			} else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
				own();
				const rows = visible();
				(event.key === "ArrowDown" ? rows[0] : rows.at(-1))?.focus();
			} else if (event.key === "Enter") {
				own();
				visible()[0]?.click();
			} else if (event.key === "Backspace" && !input.value) {
				own();
				query = "";
				void tick().then(() => ref?.focus({ preventScroll: true }));
			} else if (event.key !== "Tab") event.stopPropagation();
		};
		input.addEventListener("keydown", onKey);
		return () => input.removeEventListener("keydown", onKey);
	}
</script>

<!-- Parasol UI: the list look is the shared menu look (menu.variants.ts, [data-parasol-menu] tokens):
	padded on all sides so every item is an inset pill. Width is at least the trigger's
	(upstream fixed it to the trigger width) and grows to the widest row, up to the menu cap
	(`wide`: the window). A note (a <p> in the menu) wraps to the rows' width and never widens it. A customAnchor (a point or rect) also anchors the
	popup iframe room. -->
<DropdownMenuPortal {...portalProps}>
	<DropdownMenuPrimitive.Content
		bind:ref
		data-slot="dropdown-menu-content"
		collisionBoundary={shellBoundary()}
		data-parasol-menu=""
		{sideOffset}
		{side}
		{align}
		{customAnchor}
		{collisionPadding}
		onkeydown={(event: KeyboardEvent & { currentTarget: EventTarget & HTMLDivElement }) => {
			onkeydown?.(event);
			// Tab doesn't stay in a menu: it closes it and moves on (rule 15's keys).
			if (event.defaultPrevented || event.key !== "Tab" || !root) return;
			event.preventDefault();
			const id = event.currentTarget.id;
			trigger = id ? document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(id)}"]`) : null;
			root.tab(event.shiftKey);
		}}
		onCloseAutoFocus={(event: Event) => {
			onCloseAutoFocus?.(event);
			const tabbed = root?.tabbed;
			if (root) root.tabbed = null;
			if (!tabbed && !event.defaultPrevented && ref?.id) holdScrollAround(document.querySelector(`[aria-controls="${CSS.escape(ref.id)}"]`));
			if (!tabbed || event.defaultPrevented) return;
			const from = trigger;
			trigger = null;
			if (!from) return;
			event.preventDefault();
			if (!focusBeside(from, tabbed.back, ref)) restoreFocusTo(from);
		}}
		class={cn(
			menuMotionClass,
			"z-[var(--parasol-z-menu,70)] max-h-[calc(var(--bits-dropdown-menu-content-available-height)/var(--parasol-ui-scale,1))] min-w-[max(8rem,calc(var(--bits-dropdown-menu-anchor-width)/var(--parasol-ui-scale,1)))] [&>p]:[contain:inline-size] origin-(--bits-dropdown-menu-content-transform-origin) overflow-x-hidden overflow-y-auto data-closed:overflow-hidden",
			wide ? menuWideMaxWidthClass : menuMaxWidthClass,
			menuSurfaceClass,
			className
		)}
		{@attach blockBehindMenu}
		{@attach onlyOwnPresses}
		{@attach pointerIntent()}
		{@attach kitRoom(() => ({ side, align, sideOffset, anchor: customAnchor }))}
		{@attach paperMenu(() => customAnchor)}
		{@attach phoneSheet({ close: () => root?.close() })}
		{@attach filterable || quickPick ? menuKeys : undefined}
		{...restProps}
	>
		{#if query}
			<div class="sticky top-0 z-10 bg-parasol-menu-bg pb-(--parasol-menu-padding)">
				<input
					bind:this={field}
					class={menuSearchClass}
					type="text"
					role="searchbox"
					aria-label={filterPlaceholder}
					placeholder={filterPlaceholder}
					autocomplete="off"
					spellcheck="false"
					value={query}
					oninput={(event) => (query = event.currentTarget.value)}
					{@attach fieldKeys}
				/>
			</div>
		{/if}
		{@render children?.()}
	</DropdownMenuPrimitive.Content>
</DropdownMenuPortal>
