<!--
  Parasol UI: Drawer.Header, the Dialog's header that is also a drag area: a press on it, off its
  controls, drags the card like the handle does. `drag={false}` makes it a plain header.
-->
<script lang="ts">
	import type { ComponentProps } from 'svelte'
	import DialogHeader from '../dialog/dialog-header.svelte'

	let {
		ref = $bindable(null),
		drag = true,
		children,
		...restProps
	}: ComponentProps<typeof DialogHeader> & {
		/** A press on the header drags the card (default true). */
		drag?: boolean
	} = $props()
</script>

<DialogHeader bind:ref data-drawer-drag={drag ? '' : undefined} {...restProps}>
	{@render children?.()}
</DialogHeader>
