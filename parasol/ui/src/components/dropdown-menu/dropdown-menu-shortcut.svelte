<script lang="ts">
	import { cn, type WithElementRef } from "../../utils.js";
	import { menuShortcutClass } from "../menu/menu.variants.js";
	import ShortcutKeys from "../../ShortcutKeys.svelte";
	import type { HTMLAttributes } from "svelte/elements";

	// A row's shortcut at its end, one chip per key (design rule 16): pass `keys` ("⌘R",
	// "Alt+R", or the keys split). Children are for anything that isn't a shortcut. Keys hide
	// under a finger, where there's usually no keyboard to press them.
	let {
		ref = $bindable(null),
		class: className,
		keys,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLSpanElement>> & {
		/** The shortcut, one chip per key: "⌘R", "Alt+R", or the keys already split. */
		keys?: string | string[];
	} = $props();
</script>

<span
	bind:this={ref}
	data-slot="dropdown-menu-shortcut"
	class={cn(menuShortcutClass, keys && 'pointer-coarse:hidden', className)}
	{...restProps}
>
	{#if keys}<ShortcutKeys {keys} />{:else}{@render children?.()}{/if}
</span>
