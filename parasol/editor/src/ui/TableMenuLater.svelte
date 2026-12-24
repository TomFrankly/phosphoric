<!--
  @component
  The table's row and column menus (TableMenu.svelte), loaded once the page has shown and the browser
  is idle: a page opens without waiting for them. A grip clicked before then opens its menu as soon
  as it's in.
-->
<script module lang="ts">
	import { lazy, whenIdle } from '@parasolui/ui/lazy'

	const tableMenu = lazy(() => import('./TableMenu.svelte'), 'The table menu', { pick: (m) => m.default })
</script>

<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { untrack } from 'svelte'
	import { connectTableMenu, type TableMenuRequest } from '../extensions/table'

	let { view }: { /** The editor. */ view: EditorView } = $props()

	let asked = $state.raw<TableMenuRequest | null>(null)
	$effect(() => untrack(() => whenIdle(tableMenu)))
	$effect(() => {
		if (tableMenu.current) return
		return connectTableMenu(view, {
			open(request) {
				asked = request
				tableMenu.preload()
			},
		})
	})
</script>

{#if tableMenu.current}<tableMenu.current {view} {asked} />{/if}
