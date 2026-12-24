<!--
  Parasol UI: a surface Dialog's or Sheet's body (look="surface"). It scrolls between the header
  and the footer, which keep their place, so a long body never pushes the buttons off the card.
  `inset` makes it a well, bordered like the kit Textarea, that scrolls inside itself (a log,
  error details). Outside a surface it is a plain block.
-->
<script lang="ts">
	import { cn, type WithElementRef } from '../../utils.js'
	import type { HTMLAttributes } from 'svelte/elements'
	import { dialogLook, lookAttrs } from './dialog-look'

	let {
		ref = $bindable(null),
		class: className,
		children,
		inset = false,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
		/** A bordered well, like the Textarea, that scrolls inside itself (a log, error details). */
		inset?: boolean
	} = $props()

	const look = dialogLook()
</script>

<div
	bind:this={ref}
	data-slot="dialog-body"
	{...lookAttrs(look())}
	data-inset={inset || undefined}
	class={cn(className)}
	{...restProps}>
	{@render children?.()}
</div>
