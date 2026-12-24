<!--
  Opens the ContextMenu from code, for menus whose openers aren't Triggers or Grips: a view that
  works out the row and point itself, or an editor's grip drawn outside Svelte. Set `at` to open it
  there (a new `at` while open moves it); the Root's onOpenChange says when it closed.
  `returnTo` defaults to what has focus when it opens.
-->
<script lang="ts">
	import { untrack } from "svelte";
	import { getContextMenu, type ContextMenuOpen } from "./context-menu-state.svelte.js";

	let { at }: {
		/** Where to open the menu (a point or an element) and what for; a new one while open moves it. */
		at: ContextMenuOpen | null | undefined;
	} = $props();
	const menu = getContextMenu();

	$effect(() => {
		const open = at;
		if (!open) return;
		untrack(() => {
			const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
			menu.show({ returnTo: focused, ...open });
		});
	});
</script>
