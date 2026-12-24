<!--
  @component
  The keyboard toolbar when a host outside the page draws it (setKeyboardToolbarHost,
  keyboard-host.svelte.ts): a native shell's bar on its keyboard. It draws nothing. It tells the
  host which tools there are and which are pressed or off (`keyboardTools`), again whenever the page
  or its selection changes, and runs the one the host says was pressed (`runKeyboardTool`), with
  the same commands as KeyboardToolbar.svelte. PageEditor mounts it in that bar's place.
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { keyboardTools, runKeyboardTool } from './keyboard-toolbar'
	import type { KeyboardToolbarHost } from './keyboard-host.svelte'

	let {
		view,
		revision = 0,
		host,
		onlink,
		canLink,
		onpick,
	}: {
		/** The editor the tools act on. */
		view: EditorView
		/** Changes with each change to the page or its selection (PageEditor counts its transactions). */
		revision?: number
		/** What draws the bar. */
		host: KeyboardToolbarHost
		/** Opens the link field on the selection. */
		onlink: () => void
		/** Whether there is something to link: text selected, or the caret in a link. */
		canLink: () => boolean
		/** Opens the chooser for a picture or a video, which lands at the caret. */
		onpick: (kind: 'image' | 'video') => void
	} = $props()

	// Read again on each change to the page or the selection: the host's count, and typing.
	let seen = $state(0)
	const again = () => seen++
	$effect(() => {
		const dom = view.dom
		dom.addEventListener('input', again)
		dom.addEventListener('keyup', again)
		document.addEventListener('selectionchange', again)
		return () => {
			dom.removeEventListener('input', again)
			dom.removeEventListener('keyup', again)
			document.removeEventListener('selectionchange', again)
		}
	})
	const tools = $derived((void revision, void seen, void view.state, keyboardTools(view, { canLink })))

	function run(id: string) {
		if (view.isDestroyed) return
		runKeyboardTool(view, id, { onlink, onpick })
		again()
	}

	$effect(() => host.show(tools, run))
	$effect(() => () => host.hide())
</script>
