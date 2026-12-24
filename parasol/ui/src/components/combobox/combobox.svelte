<script lang="ts" generics="T">
	// Parasol UI: not a shadcn-svelte CLI component. shadcn's combobox recipe is Popover + Command;
	// the kit has no Command, so this is Popover + a listbox (ARIA combobox pattern), drawn
	// with the shared menu look (menu.variants.ts, [data-parasol-menu] tokens). Used by the
	// dropdowns that search or pick several (RevDropdownSelect with many options, the legacy
	// Select's searchable, creatable and multiple modes). Docs: docs/shadcn.md.
	//
	// `trigger="select"` draws the kit Select's own trigger (the same classes, chevron and sizes), so
	// a dropdown that searches looks exactly like one that doesn't. It shows `triggerText`, or the
	// chosen rows' labels, or `placeholder` in the placeholder's color; `triggerProps` puts an
	// aria-label, an id or a test id on it.
	//
	//   <Combobox trigger="select" search placeholder="Pick a country" triggerProps={{ "aria-label": "Country" }} {items} … />
	import { Popover as PopoverPrimitive } from "bits-ui";
	import { popupBoundary } from "../../portal.js";
	import type { Snippet } from "svelte";
	import { tick } from "svelte";
	import { listFade, revealRow } from "../../list-fade";
	import { cn } from "../../utils.js";
	import { kitRoom } from "../../kitRoom.js";
	import { paperMenu } from "../../paper-menus";
	import { pointerIntent } from "../../pointer-intent";
	import { waitsForTap } from "../../search-focus";
	import { searchScrollsToTop } from "../../search-scroll";
	import { focusBeside } from "../../restore-focus";
	import { clickAway } from "../../click-away";
	import { onlyOwnClicks } from "../../openMenu.js";
	import { phoneSheet } from "../../phone-sheet";
	import ParasolIcon from "../../icon.svelte";
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";
	import { Button } from "../button/index.js";
	import PopoverPortal from "../popover/popover-portal.svelte";
	import { selectTriggerClass } from "../select/trigger.variants.js";
	import {
		menuIndicatorClass,
		type MenuWidthProps,
		menuMaxWidthClass,
		menuWideMaxWidthClass,
		menuIndicatorPadClass,
		menuItemClass,
		menuLabelClass,
		menuMotionClass,
		menuOptionTextClass,
		menuPartClass,
		menuScrollClass,
		menuSplitSurfaceClass,
		menuSearchClass,
		menuSurfaceClass,
	} from "../menu/menu.variants.js";
	import { listKeyMove, moveIndex } from "../../listbox-combobox";
	import { nextComboboxIndex, typeaheadIndex } from "./combobox.keys.js";

	type Side = "top" | "right" | "bottom" | "left";
	type Align = "start" | "center" | "end";

	let {
		open = $bindable(false),
		query = $bindable(""),
		items,
		key,
		label,
		selected = () => false,
		disabled = () => false,
		header = () => false,
		onSelect,
		closeOnSelect = true,
		search = false,
		searchPlaceholder = "Find an option",
		emptyText = "No options",
		listLabel,
		multiple = false,
		side = "bottom",
		align = "start",
		sideOffset = 4,
		customAnchor,
		class: className,
		wide = false,
		style,
		trigger,
		triggerText,
		placeholder = "Select an option",
		size = "default",
		triggerProps,
		item: itemSnippet,
		top,
		footer,
		onOpenChange,
		onHighlight,
		onListEnd,
	}: {
		/** The list is open. Bindable. */
		open?: boolean;
		/** The search text (bind it to filter `items` yourself). */
		query?: string;
		/** The rows to show, already filtered. Headers are rows `header()` marks. */
		items: T[];
		/** Returns an item's unique id, which keys its row. */
		key: (item: T) => string;
		/** A row's text: shown by default and used for its accessible name. */
		label: (item: T) => string;
		/** Which rows are chosen: they show a check. Default: none. */
		selected?: (item: T) => boolean;
		/** Which rows are off: shown but can't be picked or highlighted. Default: none. */
		disabled?: (item: T) => boolean;
		/** Which rows are group headers: shown as labels over the rows after them, never picked. Default: none. */
		header?: (item: T) => boolean;
		/** Called with the row that's picked (a click or Enter). */
		onSelect: (item: T) => void;
		/** Picking a row closes the list (not with `multiple`). Default: true. */
		closeOnSelect?: boolean;
		/** Show a search field above the list. */
		search?: boolean;
		/** The search field's placeholder. Default: 'Find an option'. */
		searchPlaceholder?: string;
		/** Shown when `items` is empty. Default: 'No options'. */
		emptyText?: string;
		/** Accessible name of the list. */
		listLabel?: string;
		/** Several rows can be chosen: the list stays open on a pick and is marked multi-select. */
		multiple?: boolean;
		/** Which side of the trigger the list opens on. Default: 'bottom'. */
		side?: Side;
		/** How the list lines up with the trigger along that side. Default: 'start'. */
		align?: Align;
		/** The gap between the trigger and the list (px). Default: 4. */
		sideOffset?: number;
		/** Anchor the list to this instead of the trigger. */
		customAnchor?: HTMLElement | null;
		/** Classes added to the list's surface. */
		class?: string;
		/** Inline styles for the list's surface. */
		style?: string;
		/**
		 * The trigger: spread `props` on your own element. Leave it out to open the list from
		 * code (`open`) next to `customAnchor`; a click on the anchor then doesn't count as an
		 * outside click, so the anchor's own toggle works.
		 */
		trigger?: Snippet<[{ props: Record<string, unknown> }]> | "select";
		/** With `trigger="select"`: the text it shows. Default: the chosen rows' labels, joined. */
		triggerText?: string;
		/** With `trigger="select"`: shown, in the placeholder's color, while nothing is chosen. Default: 'Select an option'. */
		placeholder?: string;
		/** With `trigger="select"`: its height, as Select.Trigger's: 'default' (32px) or 'sm' (28px). */
		size?: "sm" | "default";
		/** With `trigger="select"`: attributes for its button (`aria-labelledby`, `aria-label`, `id`, `disabled`, `class`, `data-testid`). An `aria-labelledby` gets the shown value added, so the name says it too. */
		triggerProps?: Record<string, unknown>;
		/** One row's content (default: its label). */
		item?: Snippet<[T, { selected: boolean; highlighted: boolean }]>;
		/** Above the search field (a list title). */
		top?: Snippet;
		/** Below the list, inside the surface (e.g. a create row the caller handles). */
		footer?: Snippet;
		/** Called when the list opens or closes, with its new state. */
		onOpenChange?: (open: boolean) => void;
		/**
		 * The highlighted row changed: `how` says whether the keys moved it, the pointer did, or the
		 * list did (it opened, or its rows or search changed). For trying a row before it's picked.
		 */
		onHighlight?: (item: T | null, how: "keys" | "pointer" | "list") => void;
		/** The list was scrolled (or the keys moved) near its end: for loading more rows. */
		onListEnd?: () => void;
	} & MenuWidthProps = $props();
	// Inside a DesktopShell, flip and shift against the shell, not only the window.
	const shellBoundary = popupBoundary();

	// What the select-style trigger shows. While a search filters `items` the chosen rows may be
	// out of them: the trigger keeps what it showed before the search.
	let chosenBefore = "";
	const chosenText = $derived.by(() => {
		if (triggerText !== undefined) return triggerText;
		if (query.trim()) return chosenBefore;
		chosenBefore = items.filter((row) => !header(row) && selected(row)).map(label).join(", ");
		return chosenBefore;
	});

	const uid = $props.id();
	const listId = `${uid}-list`;
	const optionId = (index: number) => `${uid}-opt-${index}`;

	let highlighted = $state(-1);

	function highlight(index: number, how: "keys" | "pointer" | "list") {
		if (index === highlighted && how !== "list") return;
		highlighted = index;
		onHighlight?.(index >= 0 ? (items[index] ?? null) : null, how);
		if (how === "keys" && index >= items.length - 5) onListEnd?.();
	}

	function onListScroll() {
		if (listEl && listEl.scrollTop + listEl.clientHeight > listEl.scrollHeight - 200) onListEnd?.();
	}
	let listEl: HTMLElement | null = $state(null);
	let inputEl: HTMLInputElement | null = $state(null);
	let typeahead = "";
	let closedByKeyboard = false;
	/** Set when Tab (or ⇧Tab) closed the list: focus moves on from the trigger, as Tab would, instead of back to it. */
	let tabbedFrom: { trigger: HTMLElement; back: boolean; content: HTMLElement | null } | null = null;
	let typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

	const headerId = (index: number) => `${uid}-hdr-${index}`;

	// A header row opens a section: its rows go in a role=group named by the header, so a screen
	// reader hears "Recent, group" (the listbox holds only options and groups). Rows before the
	// first header stay ungrouped.
	const sections = $derived.by(() => {
		const out: { header: number; rows: number[] }[] = [];
		items.forEach((row, index) => {
			if (header(row)) out.push({ header: index, rows: [] });
			else if (out.length) out[out.length - 1].rows.push(index);
			else out.push({ header: -1, rows: [index] });
		});
		return out;
	});

	const selectable = (index: number) => {
		const row = items[index];
		return row !== undefined && !header(row) && !disabled(row);
	};

	function firstHighlight() {
		const first = nextComboboxIndex(items.length, -1, 1, selectable);
		// A search starts on the first match (the list is back at its top, design rule 22).
		if (query.trim()) return first;
		const chosen = items.findIndex((row, i) => selectable(i) && selected(row));
		return chosen >= 0 ? chosen : first;
	}

	// Each time it opens, or the rows or search change while open, start on the chosen row (else
	// the first; while searching, the first match). Callers often hand over a fresh `items` array
	// with the same rows (a re-derive, a config reload), and `selected` can change while open
	// (multiple); neither may pull the list back to the chosen row under a user who is scrolling.
	let shownRows: string | null = null;
	$effect(() => {
		if (!open) {
			shownRows = null;
			return;
		}
		const rows = items.map(key).join("\u0001") + "\u0002" + query.trim();
		if (rows === shownRows) return;
		shownRows = rows;
		highlight(firstHighlight(), "list");
		void tick().then(scrollToHighlighted);
	});

	function scrollToHighlighted() {
		if (highlighted < 0) return;
		revealRow(listEl, listEl?.querySelector(`#${CSS.escape(optionId(highlighted))}`), '[role="option"]');
	}

	function choose(index: number) {
		if (!selectable(index)) return;
		onSelect(items[index]);
		if (closeOnSelect && !multiple) setOpen(false);
	}

	/**
	 * Once open, the list keeps its opening width as a minimum until it closes: filtering can
	 * widen it but never narrows it, so an end-aligned list's left edge stays put as you type.
	 */
	function holdWidth(el: HTMLElement) {
		el.style.minWidth = "";
		if (!open) return;
		const frame = requestAnimationFrame(() => (el.style.minWidth = getComputedStyle(el).width));
		return () => cancelAnimationFrame(frame);
	}

	function setOpen(next: boolean) {
		if (open === next) return;
		// The search clears as it opens, not as it closes, so the list doesn't jump back to every
		// row while it fades out.
		if (next) query = "";
		open = next;
		onOpenChange?.(next);
	}

	function move(delta: number) {
		highlight(nextComboboxIndex(items.length, highlighted, delta, selectable), "keys");
		void tick().then(scrollToHighlighted);
	}

	function onKeydown(event: KeyboardEvent) {
		closedByKeyboard = true;
		// Escape in a search with text clears it and nothing else; on an empty field it closes (rule 76).
		if (event.key === "Escape" && event.currentTarget === inputEl && query && !event.isComposing) {
			event.preventDefault();
			event.stopPropagation();
			query = "";
			return;
		}
		// Keys used in the list stay in it (an Enter that picks must not reach the app);
		// Escape goes on to Bits UI's escape layer.
		if (event.key !== "Escape" && event.key !== "Tab") event.stopPropagation();
		switch (event.key) {
			case "ArrowDown":
				event.preventDefault();
				move(1);
				return;
			case "ArrowUp":
				event.preventDefault();
				move(-1);
				return;
			case "Home":
			case "End":
				// In the search field Home/End move the caret.
				if (event.currentTarget === inputEl) return;
				event.preventDefault();
				highlight(
					event.key === "Home" ?
						nextComboboxIndex(items.length, -1, 1, selectable)
					:	nextComboboxIndex(items.length, items.length, -1, selectable),
					"keys"
				);
				void tick().then(scrollToHighlighted);
				return;
			case "Enter":
				event.preventDefault();
				choose(highlighted);
				return;
			case "Tab": {
				const content = listEl?.closest<HTMLElement>("[data-popover-content]") ?? null;
				const trigger = content?.id ? document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(content.id)}"]`) : null;
				if (trigger) {
					event.preventDefault();
					tabbedFrom = { trigger, back: event.shiftKey, content };
				}
				setOpen(false);
				return;
			}
		}
		// PageUp / PageDown page through the list (listbox-combobox.ts); in the search field too.
		const page = listKeyMove(event);
		if (page === "pageUp" || page === "pageDown") {
			event.preventDefault();
			highlight(moveIndex(highlighted, page, items.length, { isSelectable: selectable }), "keys");
			void tick().then(scrollToHighlighted);
			return;
		}
		// Typeahead on the list when there is no search field.
		if (event.currentTarget === listEl && event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
			clearTimeout(typeaheadTimer);
			typeahead += event.key.toLowerCase();
			typeaheadTimer = setTimeout(() => (typeahead = ""), 700);
			const found = typeaheadIndex(items.map(label), typeahead, highlighted, selectable);
			if (found >= 0) {
				highlight(found, "keys");
				void tick().then(scrollToHighlighted);
			}
		}
	}
</script>

<PopoverPrimitive.Root bind:open={() => open, (next) => setOpen(next)}>
	{#if trigger === "select"}
		<PopoverPrimitive.Trigger>
			{#snippet child({ props })}
				<button
					type="button"
					{...triggerProps}
					{...props}
					data-slot="combobox-trigger"
					data-size={size}
					data-placeholder={chosenText ? undefined : ""}
					aria-labelledby={triggerProps?.["aria-labelledby"] ? `${triggerProps["aria-labelledby"]} ${uid}-value` : undefined}
					class={cn(selectTriggerClass, triggerProps?.class as string | undefined)}
				>
					<span id="{uid}-value" data-slot="select-value">{chosenText || placeholder}</span>
					<ParasolIcon name="lucide:chevron-down" class="text-muted-foreground size-4 pointer-events-none" />
				</button>
			{/snippet}
		</PopoverPrimitive.Trigger>
	{:else if trigger}
		<PopoverPrimitive.Trigger>
			{#snippet child({ props })}
				{@render trigger({ props })}
			{/snippet}
		</PopoverPrimitive.Trigger>
	{/if}
	<PopoverPortal>
		<PopoverPrimitive.Content
			data-slot="combobox-content"
			collisionBoundary={shellBoundary()}
			data-parasol-menu=""
			{side}
			{align}
			{sideOffset}
			{customAnchor}
			{style}
			collisionPadding={8}
			onInteractOutside={(event) => {
				if (!trigger && customAnchor && event.target instanceof Node && customAnchor.contains(event.target))
					event.preventDefault();
			}}
			onCloseAutoFocus={(event) => {
				// Tab closed it: focus moves on from the trigger (Bits would put it back on the trigger).
				const tabbed = tabbedFrom;
				tabbedFrom = null;
				if (tabbed) {
					event.preventDefault();
					if (!focusBeside(tabbed.trigger, tabbed.back, tabbed.content)) tabbed.trigger.focus();
					return;
				}
				// Without a trigger, a keyboard close returns focus to the anchor.
				if (trigger) return;
				event.preventDefault();
				if (closedByKeyboard) customAnchor?.focus({ preventScroll: true });
			}}
			onpointerdown={(event) => {
				closedByKeyboard = false;
				// With a search field, a press on anything in the surface that isn't a control (a heading,
				// a disabled row, the padding) keeps focus in the field rather than moving it to the list.
				if (inputEl && event.target instanceof Element && !event.target.closest("input, textarea, select, button, a, [contenteditable='true']"))
					event.preventDefault();
			}}
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				// Under a finger it opens on its options: the search waits for a tap.
				(waitsForTap(inputEl) ? listEl : (inputEl ?? listEl))?.focus({ preventScroll: true });
			}}
			class={cn(
				menuMotionClass,
				"z-[var(--parasol-z-menu,70)] flex max-h-[min(calc(var(--parasol-menu-max-height)+var(--parasol-menu-padding)*2+3rem),calc(var(--bits-popover-content-available-height)/var(--parasol-ui-scale,1)))] w-max min-w-[max(8rem,calc(var(--bits-popover-anchor-width)/var(--parasol-ui-scale,1)))] flex-col origin-(--bits-popover-content-transform-origin)",
				wide ? menuWideMaxWidthClass : menuMaxWidthClass,
				menuSurfaceClass,
				menuSplitSurfaceClass,
				className
			)}
			{@attach kitRoom(() => ({ side, align, sideOffset, anchor: customAnchor }))}
			{@attach paperMenu(() => customAnchor)}
			{@attach clickAway(() => setOpen(false))}
			{@attach holdWidth}
			{@attach onlyOwnClicks}
			{@attach phoneSheet({ close: () => setOpen(false) })}
		>
			{#if top}<div class={menuPartClass}>{@render top()}</div>{/if}
			{#if search}
				<div class={cn(menuPartClass, "relative pb-(--parasol-menu-padding)")}>
					<!-- Rule 76: a magnifier, the text, and an × once there is text. -->
					<span class="pointer-events-none absolute inset-y-0 start-[calc(var(--parasol-menu-item-inset)+var(--parasol-menu-item-px))] flex items-center pb-(--parasol-menu-padding) text-subtle-foreground">
						<ParasolIcon name="lucide:search" class="size-3.5" />
					</span>
					<input
						bind:this={inputEl}
						bind:value={query}
						type="search"
						autocomplete="off"
						spellcheck="false"
						role="combobox"
						aria-expanded="true"
						aria-controls={listId}
						aria-autocomplete="list"
						aria-label={listLabel ?? searchPlaceholder}
						aria-activedescendant={highlighted >= 0 ? optionId(highlighted) : undefined}
						placeholder={searchPlaceholder}
						size={1}
						class={cn(menuSearchClass, "ps-[calc(var(--parasol-menu-item-px)+1.375rem)] pe-8 [&::-webkit-search-cancel-button]:hidden")}
						onkeydown={onKeydown}
					/>
					<!-- The field is size 1, so it doesn't widen the menu; this holds the placeholder's width instead. -->
					<span aria-hidden="true" class={cn(menuSearchClass, "ps-[calc(var(--parasol-menu-item-px)+1.375rem)] pe-8 invisible block h-0 overflow-hidden whitespace-nowrap border-y-0 py-0")}>{searchPlaceholder}</span>
					{#if query}
						<span class="absolute inset-y-0 end-[calc(var(--parasol-menu-item-inset)+0.25rem)] flex items-center pb-(--parasol-menu-padding)">
							<Button
								variant="ghost"
								size="icon-xs"
								class="text-muted-foreground"
								aria-label="Clear search"
								tabindex={-1}
								onpointerdown={(event: PointerEvent) => event.preventDefault()}
								onclick={() => {
									query = "";
									inputEl?.focus();
								}}
							>
								<ParasolIcon name="lucide:x" class="size-3.5" />
							</Button>
						</span>
					{/if}
				</div>
			{/if}
			<!-- focus-ok: the highlighted option is the cursor (aria-activedescendant); it carries the ring in keyboard mode (twglobal.css) -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				bind:this={listEl}
				id={listId}
				role="listbox"
				aria-label={listLabel}
				aria-multiselectable={multiple || undefined}
				aria-activedescendant={!search && highlighted >= 0 ? optionId(highlighted) : undefined}
				tabindex={search ? -1 : 0}
				class={cn(menuScrollClass, "max-h-(--parasol-menu-max-height) outline-none")}
				onkeydown={onKeydown}
				onscroll={onListScroll}
				{@attach pointerIntent()}
				{@attach searchScrollsToTop(query)}
				{@attach listFade()}
			>
				{#snippet optionRow(index: number)}
					{@const row = items[index]}
					{@const isSelected = selected(row)}
					{@const isHighlighted = index === highlighted}
					<!-- Keys are handled on the list (aria-activedescendant); rows take the pointer. -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						id={optionId(index)}
						role="option"
						tabindex="-1"
						aria-selected={isSelected}
						aria-disabled={disabled(row) || undefined}
						data-slot="combobox-item"
						data-highlighted={isHighlighted ? "" : undefined}
						data-disabled={disabled(row) ? "" : undefined}
						data-selected={isSelected ? "" : undefined}
						class={cn(menuItemClass, menuOptionTextClass, menuIndicatorPadClass)}
						onpointermove={() => {
							if (selectable(index)) highlight(index, "pointer");
						}}
						onpointerdown={(event) => event.preventDefault()}
						onclick={() => choose(index)}
					>
						<span class={menuIndicatorClass}>
							{#if isSelected}<ParasolIcon name="lucide:check" />{/if}
						</span>
						<span class="flex min-w-0 flex-1 items-center gap-(--parasol-menu-item-gap)">
							{#if itemSnippet}
								{@render itemSnippet(row, { selected: isSelected, highlighted: isHighlighted })}
							{:else}
								<span class="truncate" data-slot="menu-item-text" {@attach shellTooltip({ text: label(row), truncated: true })}>{label(row)}</span>
							{/if}
						</span>
					</div>
				{/snippet}
				{#each sections as section (section.header < 0 ? "" : key(items[section.header]))}
					{#if section.header < 0}
						{#each section.rows as index (key(items[index]))}
							{@render optionRow(index)}
						{/each}
					{:else}
						<div role="group" aria-labelledby={headerId(section.header)}>
							<div id={headerId(section.header)} role="presentation" class={menuLabelClass}>{label(items[section.header])}</div>
							{#each section.rows as index (key(items[index]))}
								{@render optionRow(index)}
							{/each}
						</div>
					{/if}
				{:else}
					<div class="px-(--parasol-menu-item-px) py-(--parasol-menu-item-py) text-(length:--parasol-menu-text) leading-(--parasol-menu-line) text-subtle-foreground">
						{emptyText}
					</div>
				{/each}
			</div>
			{#if footer}<div class={menuPartClass}>{@render footer()}</div>{/if}
		</PopoverPrimitive.Content>
	</PopoverPortal>
</PopoverPrimitive.Root>
