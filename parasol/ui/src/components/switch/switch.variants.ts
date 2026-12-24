// Parasol UI: the kit Switch's look, shared by the Switch itself and by the menus' switch rows
// (DropdownMenu.CheckboxItem indicator="switch"), which draw the same track and thumb as a static
// picture of the row's state. Both read Bits UI's data-checked / data-unchecked / data-state.

/** The track: 32×18, the thumb 2px in from each end (design rule 64). */
export const switchTrackClass =
	"data-checked:bg-primary data-unchecked:bg-control-border shrink-0 rounded-full border border-transparent h-4.5 w-8 relative inline-flex items-center transition-colors"

/** The 14px thumb. */
export const switchThumbClass =
	"bg-background dark:data-unchecked:bg-foreground dark:data-checked:bg-primary-foreground rounded-full size-3.5 data-checked:translate-x-[calc(var(--spacing)*3.75)] data-unchecked:translate-x-px pointer-events-none block ring-0 transition-transform rtl:data-[state=checked]:translate-x-[calc(-100%)]"
