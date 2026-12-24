<!--
  User-created text in a menu row (a view's, property's, option's or page's name): one line that
  ends in "…" at the menu cap, with the whole text in a tooltip
  only while it's cut, on hover or when the keys highlight the row. Kit labels fit and don't need it.
  `before` and `after` are the row's own words around the name; they stay whole and touch it.

    <DropdownMenu.Item><ParasolIcon name="lucide:pencil" /><DropdownMenu.ItemText before="Rename “" text={view.name} after="”" /></DropdownMenu.Item>
-->
<script lang="ts">
	import { cn } from "../../utils.js";
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";

	let {
		text,
		before,
		after,
		class: className,
	}: {
		/** The row's name: cut short with … when it doesn't fit, the whole name in a tooltip. */
		text: string;
		/** Text before the name that is never cut short. */
		before?: string;
		/** Text after the name that is never cut short. */
		after?: string;
		/** Classes added to the text's element. */
		class?: string;
	} = $props();
</script>

{#if before || after}
	<span class={cn("flex min-w-0", className)}>
		{#if before}<span class="shrink-0 whitespace-pre">{before}</span>{/if}<span class="min-w-0 truncate" data-slot="menu-item-text" {@attach shellTooltip({ text, truncated: true })}>{text}</span>{#if after}<span class="shrink-0 whitespace-pre">{after}</span>{/if}
	</span>
{:else}
	<span class={cn("min-w-0 truncate", className)} data-slot="menu-item-text" {@attach shellTooltip({ text, truncated: true })}>{text}</span>
{/if}
