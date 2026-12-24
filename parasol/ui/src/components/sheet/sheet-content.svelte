<!--
  Parasol UI: Sheet.Content, the kit Sheet: the surface Dialog (look="surface",
  dialog-card-content.svelte) against one edge of the popup card instead of centred. It slides in
  from that edge on --parasol-duration-slow with the shadow rising alongside (dialog-surface.css),
  over the same scrim, with the same focus trap and return, Esc, keys (design rule 18) and close
  rules (dialog-rules.ts: only its scrim closes it). Bottom is the default: the popup is tall
  and narrow, so a bottom sheet keeps the content's width; left and right take 20rem (or the
  card minus 3rem).
-->
<script lang="ts">
	import type { ComponentProps } from 'svelte'
	import DialogCardContent from '../dialog/dialog-card-content.svelte'
	import type { SheetSide } from '../dialog/dialog-look'

	let {
		ref = $bindable(null),
		side = 'bottom',
		children,
		...restProps
	}: Omit<ComponentProps<typeof DialogCardContent>, 'look' | 'side' | 'size' | 'variant'> & {
		/** The edge it slides in from; left and right are 20rem wide. Default: 'bottom'. */
		side?: SheetSide
	} = $props()
</script>

<DialogCardContent
	bind:ref
	look="surface"
	{side}
	data-sheet=""
	{...restProps}>
	{@render children?.()}
</DialogCardContent>
