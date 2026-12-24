/**
 * The kit Select trigger's look, as classes: Select.Trigger uses it, and so does Combobox's
 * `trigger="select"`, so a searchable dropdown looks exactly like one without a search. The height
 * comes from `data-size` on the element: 'default' (32px) or 'sm' (28px).
 */
export const selectTriggerClass =
	"border-input data-placeholder:text-parasol-control-placeholder dark:bg-input/30 dark:hover:bg-input/50 parasol-focus aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 gap-1.5 rounded-lg border bg-transparent py-2 pr-2 pl-2.5 text-body transition-colors select-none aria-invalid:ring-3 data-[size=default]:h-8 data-[size=sm]:h-7 data-[size=sm]:rounded-[min(var(--radius-md),10px)] *:data-[slot=select-value]:flex *:data-[slot=select-value]:gap-1.5 [&_svg:not([class*='size-'])]:size-4 flex w-fit items-center justify-between whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center [&_svg]:pointer-events-none [&_svg]:shrink-0"
