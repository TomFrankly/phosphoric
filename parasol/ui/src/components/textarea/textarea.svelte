<script lang="ts">
	import { cn, type WithElementRef, type WithoutChildren } from "../../utils.js";
	import type { HTMLTextareaAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		value = $bindable(),
		class: className,
		"data-slot": dataSlot = "textarea",
		look = "kit",
		...restProps
	}: WithoutChildren<WithElementRef<HTMLTextareaAttributes>> & {
		/** Parasol UI: "parasol" drops the kit's classes and uses `class` as given (TextInput). */
		look?: "kit" | "parasol";
	} = $props();
</script>

<textarea
	bind:this={ref}
	data-slot={dataSlot}
	class={look === "parasol" ? className : cn(
		"border-input hover:border-input-hover focus-visible:border-input-focus focus-visible:ring-input-ring aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 disabled:bg-input/50 dark:disabled:bg-input/80 rounded-lg border bg-(--color-parasol-field-bg) px-2.5 py-2 text-body transition-colors focus-visible:ring-(length:--parasol-focus-ring-field-width) aria-invalid:ring-3 flex field-sizing-content min-h-16 w-full outline-none placeholder:text-subtle-foreground disabled:cursor-not-allowed disabled:opacity-50",
		className
	)}
	bind:value
	{...restProps}></textarea>
