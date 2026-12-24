<script lang="ts">
	// Parasol UI: the popup-size empty state (the desktop one is ui/desktop/EmptyState): an optional icon
	// on a muted tile, a title, a line of help, and actions. `size="sm"` is for a list row's width.
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";
	import { cn, type WithElementRef } from "../../utils.js";
	import ParasolIcon from "../../icon.svelte";
	import type { IconName } from "../../icons";

	let {
		ref = $bindable(null),
		class: className,
		icon,
		title,
		description,
		size = "default",
		descriptionClass,
		children,
		actions,
		...restProps
	}: WithElementRef<Omit<HTMLAttributes<HTMLDivElement>, "title">> & {
		/** An icon on a muted tile above the title. */
		icon?: IconName;
		/** The headline ("No flows yet"). */
		title?: string;
		/** A line of help under the title. */
		description?: string;
		/** `sm` is a bare message sized for a list row's width. Default: 'default'. */
		size?: "default" | "sm";
		/** Classes added to the help line. */
		descriptionClass?: string;
		/** The help line with markup in it (a key, a link), in place of `description`. */
		children?: Snippet;
		/** Buttons in a row under the help line. */
		actions?: Snippet;
	} = $props();

	// A bare message (size sm) reads like the list rows around it: 13px, the subtle text role.
	const describe = $derived(size === "sm" ? "text-body text-subtle-foreground" : "max-w-68 text-label text-muted-foreground");
</script>

<div
	bind:this={ref}
	role="status"
	data-slot="empty"
	data-size={size}
	class={cn("flex w-full flex-col items-center justify-center gap-1.5 text-center data-[size=default]:text-balance data-[size=default]:min-h-28 data-[size=default]:px-4 data-[size=default]:py-5 data-[size=sm]:px-2 data-[size=sm]:py-5", className)}
	{...restProps}
>
	{#if icon}
		<span data-slot="empty-icon" class="mb-1 inline-flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground"><ParasolIcon name={icon} class="size-4" /></span>
	{/if}
	{#if title}<p data-slot="empty-title" class="m-0 max-w-68 text-body leading-normal font-medium text-foreground">{title}</p>{/if}
	{#if children}
		<p data-slot="empty-description" class={cn("m-0 leading-normal", describe, descriptionClass)}>{@render children()}</p>
	{:else if description}
		<p data-slot="empty-description" class={cn("m-0 leading-normal", describe, descriptionClass)}>{description}</p>
	{/if}
	{#if actions}<div data-slot="empty-actions" class="mt-1 flex gap-2">{@render actions()}</div>{/if}
</div>
