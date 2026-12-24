<script lang="ts">
	import { cn, type WithElementRef } from "../../utils.js";
	import type { HTMLInputAttributes, HTMLInputTypeAttribute } from "svelte/elements";

	type InputType = Exclude<HTMLInputTypeAttribute, "file">;

	type Props = WithElementRef<
		Omit<HTMLInputAttributes, "type"> &
			(
				| {
						/** The input's type, as on `<input>` ("text", "email", "file"…). Default: text. */
						type: "file";
						/** The chosen files, when `type` is "file". Bindable. */
						files?: FileList;
				  }
				| {
						/** The input's type, as on `<input>` ("text", "email", "file"…). Default: text. */
						type?: InputType;
						/** The chosen files, when `type` is "file". Bindable. */
						files?: undefined;
				  }
			)
	> & {
		/** Parasol UI: "parasol" drops the kit's classes and uses `class` as given (TextInput). */
		look?: "kit" | "parasol";
	};

	let {
		ref = $bindable(null),
		value = $bindable(),
		type,
		files = $bindable(),
		class: className,
		"data-slot": dataSlot = "input",
		look = "kit",
		...restProps
	}: Props = $props();

	// Parasol UI: `look="parasol"` is the extension's TextInput. It styles the field itself from the
	// input tokens ([data-parasol-input] in kit.css), so the kit's classes stay out.
	// Parasol UI: the kit look is monochrome too (design rule 8): no dark fill, a neutral hover and
	// focus border (--input-hover / --input-focus) and a neutral halo (--parasol-focus-field-ring, the theme's field ring).
	const kitClass =
		"border-input hover:border-input-hover focus-visible:border-input-focus focus-visible:ring-input-ring aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 disabled:bg-input/50 dark:disabled:bg-input/80 h-8 rounded-lg border bg-(--color-parasol-field-bg) px-2.5 py-1 text-body transition-colors file:h-6 file:text-body file:font-medium focus-visible:ring-(length:--parasol-focus-ring-field-width) aria-invalid:ring-3 w-full min-w-0 outline-none file:inline-flex file:border-0 file:bg-transparent file:text-foreground placeholder:text-subtle-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50";
	const classes = $derived(look === "parasol" ? className : cn(kitClass, className));
</script>

{#if type === "file"}
	<input
		bind:this={ref}
		data-slot={dataSlot}
		class={classes}
		type="file"
		bind:files
		bind:value
		{...restProps}
	/>
{:else}
	<input
		bind:this={ref}
		data-slot={dataSlot}
		class={classes}
		{type}
		bind:value
		{...restProps}
	/>
{/if}
