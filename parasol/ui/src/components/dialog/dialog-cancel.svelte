<!--
  Parasol UI: a dialog's Cancel button (design rule 18): a ghost kit Button with an esc chip (rule 16).
  Escape itself is Bits UI's (it closes the top dialog only); the chip says so. Without an
  onclick it closes the dialog like Dialog.Close.
-->
<script lang="ts">
	import { Dialog as DialogPrimitive } from 'bits-ui'
	import { Button, type ButtonProps } from '../button/index.js'
	import ShortcutKeys from '../../ShortcutKeys.svelte'

	let {
		ref = $bindable(null),
		variant = 'ghost',
		keys: showKeys = true,
		children,
		onclick,
		...restProps
	}: ButtonProps & {
		/** Show the esc chip (default true). */
		keys?: boolean
	} = $props()
</script>

{#snippet label()}
	{#if children}{@render children()}{:else}Cancel{/if}
	{#if showKeys}
		<ShortcutKeys
			keys="esc"
			class="parasol-dialog-chip"
			data-dialog-chip="cancel"
			aria-hidden="true" />
	{/if}
{/snippet}

{#if onclick}
	<Button
		bind:ref
		{variant}
		data-dialog-key="cancel"
		aria-keyshortcuts="Escape"
		{onclick}
		{...restProps}>{@render label()}</Button>
{:else}
	<DialogPrimitive.Close>
		{#snippet child({ props })}
			<Button
				bind:ref
				{variant}
				data-dialog-key="cancel"
				aria-keyshortcuts="Escape"
				{...props}
				{...restProps}>{@render label()}</Button>
		{/snippet}
	</DialogPrimitive.Close>
{/if}
