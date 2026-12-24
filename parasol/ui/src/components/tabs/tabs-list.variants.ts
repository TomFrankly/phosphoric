// Parasol UI: moved out of tabs-list.svelte's <script module> so plain `tsc` (which reads
// .svelte files through an ambient declaration) can see these exports.
import type { VariantProps } from "tailwind-variants/lite";
import { tv } from "../../tv";

export const tabsListVariants = tv({
	base: "rounded-lg p-[3px] group-data-horizontal/tabs:h-8 data-[variant=line]:rounded-none group/tabs-list inline-flex w-fit items-center justify-center text-muted-foreground group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col",
	variants: {
		variant: {
			// Parasol UI: no track behind the tabs; the chosen tab is marked by its own fill
			// (tabs-trigger.svelte), as the desktop SegmentedControl.
			default: "gap-1 bg-transparent px-0 py-[2px] group-data-horizontal/tabs:h-(--parasol-control-h-md)",
			// No side padding in either variant: the first tab starts at the edge, so its label sits at
			// --parasol-tabs-inset, as the panel's text does.
			line: "gap-1 bg-transparent px-0",
		},
	},
	defaultVariants: {
		variant: "default",
	},
});

export type TabsListVariant = VariantProps<typeof tabsListVariants>["variant"];

// ---------------------------------------------------------------------------------------------
// Parasol UI: the minimal tabs (a picker's source tabs: Web, Utility, CSS …).
// Render the kit Tabs with `look="parasol"` and `data-parasol-tabs` on the list and each trigger; every
// size and colour reads a `--parasol-tab-*` token from packages/ui/styles/kit.css (the
// `[data-parasol-tabs]` block), built from the variables the UI Lab's Design knobs write. No strip,
// borders or shadow: the tabs sit on the row and tint with the text colour.
// ---------------------------------------------------------------------------------------------

/** Parasol UI: the tab row (role=tablist). */
export const parasolTabsListVariants = tv({
	base: "flex shrink-0 items-center gap-(--parasol-tab-list-gap) p-(--parasol-tab-list-pad) rounded-(--parasol-tab-list-radius) bg-(--parasol-tab-list-bg)",
});

/** Parasol UI: one tab (role=tab): a light tint on hover, a stronger one when chosen (kept on hover). */
export const parasolTabsTriggerVariants = tv({
	base: "flex shrink-0 items-center justify-center cursor-pointer select-none whitespace-nowrap h-(--parasol-tab-height) gap-(--parasol-tab-gap) pt-(--parasol-tab-pad-y) pb-(--parasol-tab-pad-y) pl-(--parasol-tab-pad-start) pr-(--parasol-tab-pad-end) rounded-(--parasol-tab-radius) border-solid border-(length:--parasol-tab-border-width) border-(color:--parasol-tab-border) bg-transparent text-(color:--parasol-tab-text) hover:bg-(--parasol-tab-hover) hover:text-(color:--parasol-tab-text-active) parasol-focus-inset data-active:text-(color:--parasol-tab-text-active) data-active:border-(color:--parasol-tab-border-active) data-active:bg-(--parasol-tab-bg-active) data-active:hover:bg-(--parasol-tab-bg-active) disabled:opacity-50 disabled:pointer-events-none",
});

/** Parasol UI: the tab's icon box. Icons are 1em, so this font size is the icon size. */
export const parasolTabsIconVariants = tv({
	base: "flex items-center justify-center text-[length:var(--parasol-tab-icon-size)]",
});

/** Parasol UI: the tab's label. */
export const parasolTabsLabelVariants = tv({
	base: "leading-[normal] not-italic text-(length:--parasol-tab-text-size) [font-weight:var(--parasol-tab-weight)]",
});
