<!--
  Parasol UI: Drawer.Root. The kit Dialog's root, with the close its Content calls when the card is
  dragged past the close point. `bind:open` and `unsaved` as on a Dialog.
-->
<script lang="ts">
	import type { ComponentProps } from 'svelte'
	import DialogRoot from '../dialog/dialog.svelte'
	import { setDrawerRoot } from './drawer-context'

	let { open = $bindable(false), ...restProps }: ComponentProps<typeof DialogRoot> = $props()

	let root: DialogRoot
	setDrawerRoot({ close: () => root.close() })
</script>

<DialogRoot bind:this={root} bind:open {...restProps} />
