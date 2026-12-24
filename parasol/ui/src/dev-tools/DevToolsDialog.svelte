<!--
  The Dev tools as a large layer over the app (DevToolsShell in the kit's surface Dialog): Esc closes
  it (on a narrow one, first back to the list), and focus goes back to where it was. Takes the
  shell's props.

    <DevToolsDialog bind:open {tools} bind:current remember="my-app" onpopout={…}>
      {#snippet page(tool)}…{/snippet}
    </DevToolsDialog>
-->
<script lang="ts">
	import type { ComponentProps } from 'svelte'
	import * as Dialog from '../components/dialog'
	import DevToolsShell from './DevToolsShell.svelte'

	type ShellProps = ComponentProps<typeof DevToolsShell>
	let {
		open = $bindable(false),
		current = $bindable(null),
		title = 'Dev tools',
		...rest
	}: Omit<ShellProps, 'onclose' | 'escBack' | 'lone' | 'current'> & {
		/** The dialog is showing. Bindable. */
		open?: boolean
		/** The open tool's id (null: the first, or the list when narrow). Bindable. */
		current?: string | null
	} = $props()

	let escBack = $state(false)
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		look="surface"
		size="lg"
		solid
		showCloseButton={false}
		aria-label={title}
		class="parasol-dev-tools-dialog"
		style="--parasol-modal-width-lg: 1200px; --parasol-modal-height-lg: 860px"
		data-testid="dev-tools"
		onEscapeKeydown={(e: KeyboardEvent) => {
			if (!escBack) return
			e.preventDefault()
			current = null
		}}>
		<DevToolsShell bind:current bind:escBack {title} {...rest} onclose={() => (open = false)} />
	</Dialog.Content>
</Dialog.Root>

