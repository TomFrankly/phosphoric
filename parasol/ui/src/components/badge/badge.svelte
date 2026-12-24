<script lang="ts">
	import { badgeVariants, type BadgeVariant } from "./badge.variants.js";
	import { cn, type WithElementRef } from "../../utils.js";
	import { appHref } from "../value/fit";
	import type { HTMLAnchorAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		href,
		class: className,
		variant = "default",
		children,
		onclick,
		...restProps
	}: WithElementRef<HTMLAnchorAttributes> & {
		/** The badge's style: default, secondary, destructive, outline, ghost or link. Default: 'default'. */
		variant?: BadgeVariant;
	} = $props();
</script>

<!-- Parasol UI: with an onclick and no href it is a button. -->
<svelte:element
	this={href ? "a" : onclick ? "button" : "span"}
	type={!href && onclick ? "button" : undefined}
	bind:this={ref}
	data-slot="badge"
	href={appHref(href) ?? undefined}
	{onclick}
	class={cn(badgeVariants({ variant }), onclick && "cursor-pointer", className)}
	{...restProps}
>
	{@render children?.()}
</svelte:element>
