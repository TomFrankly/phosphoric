<!--
  @component
  The emoji list at the caret while a `:query` is open (extensions/emoji): each row an emoji and its
  name, the best matches first. The caret stays in the text: ↑ ↓ move the highlighted row, Enter or
  Tab picks it, Escape closes the list, and a click picks a row. Drawn by the page editor with its
  `emoji` option (emoji-ui.ts).
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import type { EditorView } from 'prosemirror-view'
	import { pointerIntent } from '@parasolui/ui/pointer'
	import { revealRow } from '@parasolui/ui/list'
	import { menuActionTextClass, menuItemClass, menuSurfaceClass } from '@parasolui/ui/overlay'
	import { runtimeOf } from '../core/runtime'
	import { connectEmojiMenu, insertEmoji, type EmojiMenuState } from '../extensions/emoji'
	import { kitEmoji, preloadKitEmoji, type EmojiHit } from './emoji-ui'
	import { clamp, fixedAt, floating, windowArea } from './floating'

	let { view }: { /** The editor. */ view: EditorView } = $props()

	let open = $state<EmojiMenuState>(null)
	let hits = $state<EmojiHit[]>([])
	let index = $state(0)
	let list = $state<HTMLElement | null>(null)
	let menuHeight = $state(0)
	const uid = $props.id()
	const search = $derived(runtimeOf(view.state)?.ctx.options.emojiSearch ?? kitEmoji)

	/** Picks a row: the emoji in place of the `:query`. */
	function pick(hit: EmojiHit | undefined) {
		if (!open || !hit) return
		insertEmoji(view, open, hit.emoji)
	}

	function move(by: number) {
		if (!hits.length) return
		index = (index + by + hits.length) % hits.length
		queueMicrotask(() => revealRow(list, list?.querySelector('[data-highlighted]')))
	}

	$effect(() => {
		if (search === kitEmoji) preloadKitEmoji()
		const editor = view
		// Connecting reports at once: what that sets isn't this effect's to follow.
		return untrack(() => connectEmojiMenu(editor, {
			update: (state) => {
				const was = open
				// Every change in the page reports; only a different query or place redraws.
				if (was?.query === state?.query && was?.from === state?.from && was?.box.left === state?.box.left && was?.box.bottom === state?.box.bottom) return
				if (was?.query !== state?.query) index = 0
				open = state
			},
			key(event) {
				if (!hits.length || event.metaKey || event.ctrlKey || event.altKey) return false
				if (event.key === 'ArrowDown') move(1)
				else if (event.key === 'ArrowUp') move(-1)
				else if (event.key === 'Enter' || event.key === 'Tab') pick(hits[index])
				else return false
				return true
			},
		}))
	})

	const query = $derived(open?.query)
	// The rows for the query; a newer query aborts the one before it.
	$effect(() => {
		if (query === undefined) {
			hits = []
			return
		}
		const ask = new AbortController()
		const q = query
		Promise.resolve(search(q, ask.signal)).then(
			(found) => {
				if (!ask.signal.aborted) hits = found
			},
			() => {
				if (!ask.signal.aborted) hits = []
			},
		)
		return () => ask.abort()
	})

	// The page is the list's combobox, as with the `/` menu.
	const listed = $derived(query !== undefined && hits.length > 0)
	$effect(() => {
		const el = view.dom
		if (!listed) return
		el.setAttribute('aria-controls', `${uid}-list`)
		el.setAttribute('aria-autocomplete', 'list')
		el.setAttribute('aria-activedescendant', `${uid}-${Math.min(index, hits.length - 1)}`)
		return () => ['aria-controls', 'aria-autocomplete', 'aria-activedescendant'].forEach((a) => el.removeAttribute(a))
	})

	const style = $derived.by(() => {
		if (!open) return ''
		// Below the caret, above it when there's no room; inside the window and the shell around it.
		const area = windowArea(view.dom)
		const below = open.box.bottom + 6
		const top = below + menuHeight > area.bottom - 8 ? Math.max(area.top + 8, open.box.top - menuHeight - 6) : below
		return fixedAt(view.dom, clamp(open.box.left, area.left + 8, area.right - 264), top)
	})
</script>

{#if open && hits.length}
	<div
		use:floating={view.dom}
		class="pm-float fixed flex max-h-72 w-64 flex-col overflow-y-auto {menuSurfaceClass}"
		data-slot="emoji-menu"
		data-parasol-menu=""
		{style}
		bind:offsetHeight={menuHeight}
		role="listbox"
		id="{uid}-list"
		aria-label="Emoji"
		tabindex="-1"
		onmousedown={(e) => e.preventDefault()}
		data-testid="emoji-menu"
		bind:this={list}
		{@attach pointerIntent({ onhover: (row) => (index = Number(row.dataset.index)), resetOn: hits })}
	>
		{#each hits as hit, i (hit.emoji + i)}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<div
				class="{menuItemClass} {menuActionTextClass}"
				role="option"
				id="{uid}-{i}"
				tabindex="-1"
				aria-selected={i === index}
				data-highlighted={i === index ? '' : undefined}
				data-index={i}
				onclick={() => pick(hit)}
				data-testid="emoji-row"
			>
				<span class="pm-emoji" aria-hidden="true">{hit.emoji}</span>
				<span class="min-w-0 flex-1 truncate">{hit.label}</span>
			</div>
		{/each}
	</div>
{/if}

<style>
	/* The kit's menu surface, as the / and @ lists wear it (SlashMenu.svelte). */
	.pm-float {
		z-index: 60;
		box-shadow: var(--parasol-elevation-popover);
	}
	.pm-emoji {
		width: 1.25rem;
		text-align: center;
		font-size: var(--parasol-type-title);
		line-height: 1;
	}
</style>
