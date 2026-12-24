<!--
  @component
  The notice under a page that changed somewhere else while someone was typing in it: the blocks
  both sides changed, with the other side's words, Keep both and Keep mine. It stays in view at the bottom of the page until it's answered.
  PageEditor draws it.
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { Button } from '@parasolui/ui/button'
	import { Notice } from '@parasolui/ui/notice'
	import { keepBoth, wordsOf, type Conflict } from './changed-elsewhere'

	let {
		view,
		conflicts,
		onanswer,
	}: {
		/** The page's editor. */
		view: EditorView
		/** The blocks both sides changed. */
		conflicts: Conflict[]
		/** One of the two was chosen, and the page has it. */
		onanswer: () => void
	} = $props()

	function both() {
		keepBoth(view, conflicts)
		onanswer()
		view.focus()
	}
</script>

<div class="sticky bottom-2 z-10 mt-2" data-testid="changed-elsewhere">
	<Notice tone="warn" icon="lucide:triangle-alert">
		<span class="block">This text was also changed somewhere else. Yours is on the page; the other version is:</span>
		<span class="mt-1 block max-h-40 overflow-y-auto text-foreground">
			{#each conflicts as c (c)}<q class="block line-clamp-4">{wordsOf(c.theirs)}</q>{/each}
		</span>
		{#snippet action()}
			<Button size="xs" variant="outline" onclick={both}>Keep both</Button>
			<Button size="xs" variant="ghost" onclick={onanswer}>Keep mine</Button>
		{/snippet}
	</Notice>
</div>
