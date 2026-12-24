<!--
  @component
  The page editor's find and replace bar, floating at the top right of the page's visible part.
  ⌘F in the page opens it with the selected text and puts the caret in its field; Escape (or Close)
  hides it and gives the page its focus back, with the current match selected.

  A row to find (show/hide Replace, the field, Match Case, the count, Previous, Next, Close) over a
  row to replace (the field, Replace, Replace All). Typing searches 80 ms after the last key; Enter
  and ⇧Enter step; ⌘G and ⇧⌘G step from anywhere in the window while the bar shows (the page's
  own keys select the match there); Enter in the replace field replaces, ⌘Enter replaces all.
  Clicking the bar's buttons leaves the focus where it was, so the caret stays in the field or the
  page.

  The bar itself is the kit's (@parasolui/ui/find-bar, shared with apps that find in their own lists);
  this places it and drives it from the find extension.
-->
<script lang="ts">
	import { onDestroy, onMount } from 'svelte'
	import type { EditorView } from 'prosemirror-view'
	import { FindBar } from '@parasolui/ui/find-bar'
	import { clearSearch, findState, onFindChange, registerFindBar, replaceAll, replaceCurrent, setSearch, stepMatch } from '../extensions/find'
	import { paneOf } from '../extensions/scroll'
	import { fixedAt, floating, windowArea } from './floating'

	let { view }: { view: EditorView } = $props()

	let shown = $state(false)
	let query = $state('')
	let caseSensitive = $state(false)
	// Kept across a close and reopen, as the query is.
	let replacing = $state(false)
	let replacement = $state('')
	let total = $state(0)
	let current = $state(0)
	let bar = $state<ReturnType<typeof FindBar> | null>(null)
	let barWidth = $state(0)
	let place = $state('visibility:hidden')

	function sync() {
		const s = findState(view.state)
		total = s.matches.length
		current = s.index + 1
	}
	/** The top right of the part of the page that shows. */
	function measure() {
		if (!shown) return
		const box = view.dom.getBoundingClientRect()
		const pane = paneOf(view.dom.parentElement)
		const page = pane === document.scrollingElement || pane === document.documentElement
		const room = windowArea(view.dom)
		const area = page ? room : pane.getBoundingClientRect()
		const right = Math.min(box.right, area.right, room.right) - 8
		// The pane's top, over its padding and clear of the first line, whether or not it's full enough to scroll; with no pane, the page's top.
		const top = Math.max(page ? box.top : area.top, room.top) + 8
		place = fixedAt(view.dom, Math.max(area.left + 8, right - barWidth), top)
	}
	$effect(() => {
		void barWidth
		measure()
	})

	/** Shows the bar with the selected text (one line of it), or selects the field's text while it shows. */
	function open() {
		const sel = view.state.selection
		const picked = sel.empty ? '' : view.state.doc.textBetween(sel.from, sel.to, '\n')
		if (picked && !picked.includes('\n')) query = picked
		shown = true
		measure()
		search()
		void bar?.focus()
		// First open: the bar is drawn after this, so focus it once it is.
		if (!bar) queueMicrotask(() => void bar?.focus())
	}
	/** Hides the bar and gives the page back its focus, the current match selected. */
	function close() {
		if (!shown) return
		shown = false
		if (view.isDestroyed) return
		clearSearch(view, true)
		view.focus()
	}

	function search() {
		setSearch(view, query, caseSensitive)
		sync()
	}
	function step(dir: 1 | -1) {
		if (findState(view.state).query !== query) return search()
		stepMatch(view, dir)
	}

	let stopListening = () => {}
	let unregister = () => {}
	onMount(() => {
		stopListening = onFindChange(view, sync)
		unregister = registerFindBar(view, { open, shown: () => shown })
		addEventListener('scroll', measure, { capture: true, passive: true })
		addEventListener('resize', measure)
	})
	onDestroy(() => {
		stopListening()
		unregister()
		removeEventListener('scroll', measure, { capture: true })
		removeEventListener('resize', measure)
	})
</script>

{#if shown}
	<div use:floating={view.dom} class="pm-float pm-find-bar fixed" style={place} bind:offsetWidth={barWidth}>
		<FindBar
			bind:this={bar}
			bind:query
			bind:caseSensitive
			bind:replacing
			bind:replacement
			{total}
			{current}
			replace
			onsearch={search}
			onstep={step}
			onreplace={(r) => replaceCurrent(view, r)}
			onreplaceall={(r) => replaceAll(view, r)}
			onclose={close}
		/>
	</div>
{/if}

<style>
	.pm-find-bar {
		z-index: 60;
	}
</style>
