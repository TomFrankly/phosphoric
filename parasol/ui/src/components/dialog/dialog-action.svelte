<!--
  Parasol UI: a dialog's primary button (design rule 18). A kit Button that the dialog's keys press:
  ↵ when focus isn't in a multi-line field or on another button, ⌘↵ (Ctrl+↵ off a Mac) from
  anywhere in the dialog. It shows its key as a chip (rule 16).

  `destructive` draws it red (variant="destructive"). A destructive action that can't be undone
  takes ⌘↵ only, and the dialog opens on Cancel; say `undoable` when it can be (a toast with
  Undo, a restore from Settings > Archive), and ↵ confirms as in any other dialog.

  `modEnter` makes ⌘↵ the only key for any primary: for a form whose ↵ already means something
  else (opening its menus, a new line in its prompt).
-->
<script lang="ts">
	import { Button, type ButtonProps } from '../button/index.js'
	import ShortcutKeys from '../../ShortcutKeys.svelte'
	import { isMacOs } from '../../shortcut-keys'
	import { kitHost } from '../../host'
	import { confirmKeyCaps, confirmKeyFor } from './dialog-keys'

	let {
		ref = $bindable(null),
		variant,
		destructive = false,
		undoable = false,
		modEnter = false,
		keys: showKeys = true,
		children,
		...restProps
	}: ButtonProps & {
		/** A destructive action: with `undoable` off, only ⌘↵ (Ctrl+↵) presses it. `variant="destructive"` does the same. */
		destructive?: boolean
		/** The destructive action can be undone, so a plain ↵ presses it. */
		undoable?: boolean
		/** Only ⌘↵ (Ctrl+↵) presses it, never a plain ↵. */
		modEnter?: boolean
		/** Show the key chip (default true). */
		keys?: boolean
	} = $props()

	const mac = $derived(isMacOs(kitHost().os?.()))
	const isDestructive = $derived(destructive || variant === 'destructive')
	const confirmKey = $derived(modEnter ? 'mod-enter' : confirmKeyFor({ destructive: isDestructive, undoable }))
	const caps = $derived(confirmKeyCaps(confirmKey, mac))
</script>

<Button
	bind:ref
	variant={isDestructive ? 'destructive' : (variant ?? 'default')}
	data-dialog-key="primary"
	data-dialog-confirm={confirmKey}
	aria-keyshortcuts={confirmKey === 'enter' ? 'Enter'
	: mac ? 'Meta+Enter'
	: 'Control+Enter'}
	{...restProps}>
	{@render children?.()}
	{#if showKeys}
		<ShortcutKeys
			keys={caps}
			class="parasol-dialog-chip"
			data-dialog-chip="primary"
			aria-hidden="true" />
	{/if}
</Button>
