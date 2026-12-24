// Parasol UI: one look for every menu and dropdown list in the app (kit DropdownMenu and its
// submenus, kit Select, the combobox). Each part reads the [data-parasol-menu] tokens declared in
// packages/ui/styles/kit.css, so a token or a Design knob moves them all. Docs: docs/shadcn.md
// ("Menus and dropdowns").
//
// The inset rule: the list surface pads all four sides and every row
// sits inside that padding, so each item's highlight is a rounded pill a small margin from the
// list edge, selected or not, options and footer actions alike. Nothing here may use negative
// margins to bleed a row to the edge. A list that scrolls inside the surface carries the side
// padding itself, so its scrollbar sits at the edge (menuScrollClass, design rule 10).

/** The list surface: the element that carries `data-parasol-menu`. */
// focus-ok: the surface holds no focus ring; its items (menuitem/option) draw it inside (twglobal.css)
export const menuSurfaceClass =
	'bg-parasol-menu-bg text-foreground border-(length:--parasol-menu-border-width) border-parasol-menu-border rounded-(--parasol-menu-radius) shadow-(--parasol-menu-shadow) py-(--parasol-menu-padding) px-(--parasol-menu-item-inset) outline-none'

/** The `wide` prop of every kit menu list (DropdownMenu, ContextMenu, Select, Combobox). */
export type MenuWidthProps = {
	/** Grows past the menu cap, up to the window: for the rare menu whose rows must show long text whole. */
	wide?: boolean
}

/** The kit's menu cap (rule 115): user text past it ends in "…" (`ItemText`). */
export const menuMaxWidthClass = 'max-w-[min(var(--parasol-menu-cap,20rem),calc(100vw/var(--parasol-ui-scale,1)-1rem))]'

/** A submenu placed below its row: the menu cap, within the room beside the row. */
export const menuBelowMaxWidthClass = 'max-w-[min(var(--parasol-menu-cap,20rem),calc(var(--bits-menu-content-available-width)/var(--parasol-ui-scale,1)))]'

/** A `wide` menu's widest: the window less 1rem. */
export const menuWideMaxWidthClass = 'max-w-[calc(100vw/var(--parasol-ui-scale,1)-1rem)]'

/** How much smaller a menu starts (and ends), from its trigger's side (`origin-(--bits-…-transform-origin)`). */
export const MENU_SCALE_FROM = 0.96

/**
 * Open/close motion the kit uses for floating content (menus, popovers): the `.parasol-pop` rules in
 * styles/motion.css. Transitions, not keyframes, so a quick second click turns the motion around
 * from where it is (flourish 2). Transform and opacity only (design rule 12). It grows out of its
 * trigger (each content sets its transform origin from Bits UI) from `MENU_SCALE_FROM` while it
 * fades in, over the `base` step on the `enter` curve, and leaves the same way backwards,
 * quicker: `EXIT_FACTOR` (motion/travel.ts, rule 61) of `base` on `exit`. Under reduced motion and
 * Disable animations it crossfades over `--parasol-duration-fade` and doesn't scale (flourish 41).
 * The app's context menu unmounts instead of closing, so its exit is `leaveMenu`
 * (motion/leave.ts) on these values.
 */
export const menuMotionClass = 'parasol-pop'

/**
 * A row (or label) that lines up with rows that have a leading icon: `data-inset`, for a menu that
 * the automatic text column (kit.css, --parasol-menu-lead) doesn't cover.
 */
export const menuInsetClass = 'data-inset:[--parasol-menu-lead:var(--parasol-menu-text-start)]'

/**
 * One row: an action, an option, a checkbox or radio row, a submenu trigger. The highlight
 * (pointer or keyboard) is the menu highlight colour on the rounded row: a focused row that is
 * highlighted shows that fill and no ring, as macOS menus do (`.parasol-menu-row`, app.css). A row holding the kit
 * Switch (18px, taller than the text line) drops its vertical padding so it stays the menu's row
 * height like every other row.
 */
export const menuItemClass =
	"parasol-menu-row relative flex w-full min-w-0 [&:has([data-slot=menu-item-text])]:whitespace-nowrap cursor-pointer select-none items-center parasol-focus-inset min-h-(--parasol-menu-item-h) gap-(--parasol-menu-item-gap) rounded-(--parasol-menu-item-radius) px-(--parasol-menu-item-px) ps-[var(--parasol-menu-lead,var(--parasol-menu-item-px))] py-(--parasol-menu-item-py) has-[[data-slot=switch]]:py-0 text-left text-(length:--parasol-menu-text) leading-(--parasol-menu-line) data-highlighted:bg-parasol-menu-highlight data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--parasol-menu-icon)"

/**
 * A menu's rows (actions, checkbox, radio and submenu rows) are quieter than body text until
 * highlighted (the app's context menu look), all the same color.
 */
export const menuActionTextClass = 'text-muted-foreground data-highlighted:text-foreground'

/** A list of options only (Select, Combobox) uses body text. */
export const menuOptionTextClass = 'text-foreground'

/** A destructive action: quiet, red when highlighted. */
export const menuDangerTextClass = 'text-muted-foreground data-highlighted:text-parasol-menu-danger'

/** Rows with an indicator (check, radio) on the right keep room for it. */
export const menuIndicatorPadClass = 'pr-[calc(var(--parasol-menu-item-px)*2+var(--parasol-menu-indicator))]'

/** Where the check sits in a row that has one. */
export const menuIndicatorClass =
	'pointer-events-none absolute top-0 right-(--parasol-menu-item-px) flex w-(--parasol-menu-indicator) h-(--parasol-menu-item-h) items-center justify-center'

/**
 * A section header: smaller than the rows, medium weight, muted (Notion's "Data source settings").
 * It starts at the rows' leading edge, where their icons start, as Notion's headings do; `inset`
 * starts it at the text column instead.
 */
export const menuLabelClass =
	'w-full px-(--parasol-menu-label-px) data-inset:ps-(--parasol-menu-text-start) py-(--parasol-menu-label-py) text-left text-caption leading-(--parasol-menu-line) font-medium text-subtle-foreground select-none'

/** A divider between groups, inset to line up with the row text. */
export const menuSeparatorClass =
	'pointer-events-none my-(--parasol-menu-separator-my) mx-(--parasol-menu-separator-mx) h-px bg-parasol-menu-separator'

/**
 * A row's shortcut at its end. Its chips (18px) are taller than the row's text line, so the
 * holder is the line's height and the chips overflow it a hair: a row with a shortcut is the same
 * height as one without (it was 0.66px taller).
 */
export const menuShortcutClass =
	'ml-auto inline-flex shrink-0 items-center max-h-(--parasol-menu-line) text-(length:--parasol-menu-text) text-subtle-foreground'

/**
 * The scrolling list inside a surface that also has fixed parts (a search field, a header, a
 * footer). Design rule 10: the scrollbar sits at the menu's edge, with the side inset between it
 * and the rows. A scrollbar is drawn outside its scroller's padding, so the list carries the
 * side inset itself and the surface drops its own (`menuSplitSurfaceClass`); each fixed part
 * takes the inset with `menuPartClass`. A surface that scrolls as a whole (Select, DropdownMenu)
 * already has its scrollbar at the edge and needs none of this.
 */
export const menuScrollClass = 'min-h-0 overflow-y-auto overscroll-contain px-(--parasol-menu-item-inset)'

/** Add after `menuSurfaceClass` on a surface whose list scrolls inside it (`menuScrollClass`). */
export const menuSplitSurfaceClass = 'px-0'

/** A fixed part (search, header, footer) next to a `menuScrollClass` list. */
export const menuPartClass = 'shrink-0 px-(--parasol-menu-item-inset)'

/**
 * A search field at the top of a list: a subtle line, darker on hover, the focus grey at 2px on focus, no halo (rule 8).
 * Its corners are a field's (`--radius-md`, as SearchField's and GalleryPicker's searches), not a row's pill radius.
 */
export const menuSearchClass =
	'w-full rounded-md border border-border-subtle bg-transparent px-(--parasol-menu-item-px) py-(--parasol-menu-item-py) text-(length:--parasol-menu-text) leading-(--parasol-menu-line) text-foreground placeholder:text-subtle-foreground outline-none transition-[border-color,box-shadow] hover:border-input-hover focus:border-input-focus focus:shadow-[inset_0_0_0_1px_var(--input-focus)]'

/**
 * A row's name when something follows it (a SubTrigger's value, a switch row's switch): it takes
 * the room and is the part that shortens, ending in an ellipsis, so what follows stays whole. A
 * leading icon in it sits inline, the row's gap after it.
 */
export const menuRowNameClass =
	'min-w-0 flex-1 truncate [&>svg]:inline-block [&>svg]:align-middle [&>svg]:me-(--parasol-menu-item-gap)'

/**
 * A SubTrigger's current value ("Sort by   Date ›", Notion's "Notify me   Comments ›"): muted,
 * before the chevron, on one line, never shrinking. It stays muted when the row is highlighted.
 */
export const menuRowValueClass = 'shrink-0 whitespace-nowrap text-muted-foreground'
