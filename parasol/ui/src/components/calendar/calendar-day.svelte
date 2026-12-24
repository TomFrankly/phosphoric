<script lang="ts">
	import { buttonVariants } from "../button/index.js";
	import { cn } from "../../utils.js";
	import { Calendar as CalendarPrimitive } from "bits-ui";

	let {
		ref = $bindable(null),
		class: className,
		// Parasol UI: `look="parasol"` drops the upstream classes and uses only `class` (the date picker's look).
		look = "kit",
		...restProps
	}: CalendarPrimitive.DayProps & {
		/** `parasol` drops the kit classes and uses only `class` (the date picker's look). Default: 'kit'. */
		look?: "kit" | "parasol";
	} = $props();
</script>

<CalendarPrimitive.Day
	bind:ref
	class={look === "parasol" ? className : cn(
		buttonVariants({ variant: "ghost" }),
		"flex size-(--cell-size) flex-col items-center justify-center gap-1 p-0 leading-none font-normal whitespace-nowrap select-none",
		// Parasol UI: today is a ring and a bold number in the primary text color (Linear's), quieter than the chosen day's fill and never the error red.
		"[&[data-today]:not([data-selected])]:text-primary-text [&[data-today]:not([data-selected])]:font-semibold [&[data-today]:not([data-selected])]:ring-1 [&[data-today]:not([data-selected])]:ring-inset [&[data-today]:not([data-selected])]:ring-primary-text [&[data-today][data-disabled]]:text-muted-foreground",
		"data-[selected]:bg-primary dark:data-[selected]:hover:bg-accent/50 data-[selected]:text-primary-foreground",
		// Outside months: the disabled text role, a step under unavailable days (they belong to another month)
		"[&[data-outside-month]:not([data-selected])]:text-disabled-foreground [&[data-outside-month]:not([data-selected])]:hover:text-accent-foreground",
		// Disabled
		"data-[disabled]:text-muted-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
		// Unavailable: dimmed to the subtle text role, no strike (a column of struck-through weekends is noise)
		"data-[unavailable]:text-subtle-foreground",
		// hover
		"dark:hover:text-accent-foreground",
		// focus
		"parasol-focus-inset focus:relative",
		// inner spans
		"[&>span]:text-label [&>span]:opacity-70",
		className
	)}
	{...restProps}
/>
