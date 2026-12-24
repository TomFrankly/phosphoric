<script lang="ts">
	// Parasol UI: ParasolIcon instead of @lucide/svelte (bundled icons only).
	import ParasolIcon from "../../icon.svelte";
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import { buttonVariants, type ButtonVariant } from "../button/index.js";
	import { cn } from "../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		children,
		variant = "ghost",
		...restProps
	}: CalendarPrimitive.NextButtonProps & {
		/** The button's style, as Button's `variant`. Default: 'ghost'. */
		variant?: ButtonVariant;
	} = $props();
</script>

{#snippet Fallback()}
	<ParasolIcon name="lucide:chevron-right" class="size-4" />
{/snippet}

<CalendarPrimitive.NextButton
	bind:ref
	class={cn(
		buttonVariants({ variant }),
		"size-(--cell-size) bg-transparent p-0 select-none disabled:opacity-50 rtl:rotate-180",
		className
	)}
	children={children || Fallback}
	{...restProps}
/>
