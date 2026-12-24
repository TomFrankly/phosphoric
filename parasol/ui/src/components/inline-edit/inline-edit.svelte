<!--
  Text typed in place: a name or a title that reads as plain text and, while `editing`, is a
  field over that text with the text selected. Enter or leaving the field keeps what was typed,
  Esc drops it. A click elsewhere keeps it and does what it was aimed at too (another row, a
  button), as Google Sheets and Notion do. It hands the trimmed text to `oncommit` and changes nothing itself: the owner
  decides what an empty or an unchanged name means. When it finishes, the focus goes back to the
  nearest `[data-focus-park]` ancestor (a list or a table that holds the focus for its keys), so
  the keys keep working.

  Use it for renaming a thing where it stands: a card's title, a column's name, a row in a
  sidebar. For a value in a form, use Input.

    <InlineEdit value={name} bind:editing label="Name of the view" oncommit={(text) => text && (name = text)} />

  Turn `editing` on from the owner's own trigger (F2, a double-click, a menu's Rename). Where
  something else stands in the text's place when not editing (a sidebar row, a header's button),
  render it only while editing: {#if renaming}<InlineEdit editing value={name} … />{/if}.

  `look="quiet"`: text you click to type in, where it stands. No field edge and no fill, at rest,
  under the pointer or while typing: the text turns into a caret where you clicked, and the field
  takes the text's exact place and size. A click opens it by itself; an owner that takes the press
  (a list row) can turn `editing` on from its own press and still gets the caret where it landed.
  Use it where a title is meant to be typed in on a click (a list set to rename on click); keep
  the default look where editing is a separate step (F2, a menu's Rename).

    <InlineEdit look="quiet" value={title} bind:editing label="Title" oncommit={rename} />
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements'
	import { cn } from '../../utils.js'
	import { clickAway } from '../../click-away'

	let {
		value,
		editing = $bindable(false),
		oncommit,
		oncancel,
		placeholder = 'Untitled',
		label = 'Name',
		select = 'all',
		class: cls,
		fieldClass,
		textProps,
		children,
		look = 'field',
		...rest
	}: Omit<HTMLInputAttributes, 'value' | 'class' | 'children' | 'placeholder' | 'select'> & {
		/** The text as it stands. */
		value: string
		/** Whether the field is open. Bind it, or render the part only while editing. */
		editing?: boolean
		/** Enter or leaving the field: the trimmed text, changed or not, empty or not, and the Enter press when that kept it (so an owner can read Shift or ⌘). */
		oncommit: (text: string, enter?: KeyboardEvent) => void
		/** Esc: what was typed is dropped. It's handed over (trimmed) for an owner that keeps it in a case of its own (a new row's title). */
		oncancel?: (typed: string) => void
		/** Shown, muted, in place of an empty text, and in the empty field. */
		placeholder?: string
		/** The field's accessible name, e.g. "Name of Status". */
		label?: string
		/** What opening the field does with the text: select all of it, or put the caret at its end. */
		select?: 'all' | 'end'
		/** Classes for the text and the field alike (a weight, a size). */
		class?: string
		/** Classes for the field only, e.g. a height or margins where it stands in a row of controls. */
		fieldClass?: string
		/** Attributes for the text's element (a data attribute the owner looks for, say). Other attributes go to the field. */
		textProps?: HTMLAttributes<HTMLSpanElement>
		/** The text as shown when not editing, when it is more than the plain value. */
		children?: Snippet
		/** 'field': a field over the text while editing. 'quiet': no edge or fill ever; a click types where it lands. */
		look?: 'field' | 'quiet'
	} = $props()
	const quiet = $derived(look === 'quiet')
	/** Quiet: where in the text a press landed, so the caret opens there. */
	let at: number | null = null
	function caretAt(e: PointerEvent): void {
		const span = e.currentTarget as HTMLElement
		const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null }
		const pos = doc.caretPositionFromPoint?.(e.clientX, e.clientY)
		const r = pos ? null : document.caretRangeFromPoint?.(e.clientX, e.clientY)
		const node = pos?.offsetNode ?? r?.startContainer
		const off = pos?.offset ?? r?.startOffset
		if (!node || off === undefined || !span.contains(node)) {
			at = null
			return
		}
		const range = document.createRange()
		range.setStart(span, 0)
		range.setEnd(node, off)
		at = range.toString().length
	}

	let input = $state<HTMLInputElement>()
	/** Removing the focused field fires a blur: one finish per edit. */
	let done = false

	$effect(() => {
		if (!editing || !input) return
		done = false
		input.focus()
		const landed = at
		at = null
		if (quiet && landed !== null) input.setSelectionRange(Math.min(landed, input.value.length), Math.min(landed, input.value.length))
		else if (select === 'end') input.setSelectionRange(input.value.length, input.value.length)
		else input.select()
	})

	function finish(keep: boolean, refocus: boolean, enter?: KeyboardEvent) {
		if (done || !input) return
		done = true
		const text = input.value.trim()
		const park = refocus ? input.closest<HTMLElement>('[data-focus-park]') : null
		editing = false
		if (keep) void (enter ? oncommit(text, enter) : oncommit(text))
		else oncancel?.(text)
		park?.focus({ preventScroll: true })
	}
</script>

{#if editing}
	<!-- The field covers the text exactly: its padding is taken back by its margins, so nothing moves. -->
	<input
		{...rest}
		bind:this={input}
		class={cn(
			quiet
				? 'parasol-inline-edit parasol-inline-edit-quiet block w-full min-w-0 border-0 bg-transparent p-0 placeholder:text-subtle-foreground'
				: 'parasol-inline-edit parasol-field-focus -mx-1 -my-0.5 block w-[calc(100%+2*var(--parasol-space-1))] min-w-0 rounded-(--parasol-radius-4) bg-background px-1 py-0.5 placeholder:text-subtle-foreground',
			cls,
			fieldClass,
		)}
		{value}
		{placeholder}
		aria-label={label}
		onkeydown={(e) => {
			// Keys typed in the field are text, never the surrounding list's shortcuts.
			e.stopPropagation()
			if (e.isComposing) return
			if (e.key === 'Enter') (e.preventDefault(), finish(true, true, e))
			else if (e.key === 'Escape') (e.preventDefault(), finish(false, true))
		}}
		onblur={(e) => finish(true, !e.relatedTarget)}
		{@attach clickAway(() => finish(true, true), { through: true })}
		onpointerdown={(e) => e.stopPropagation()}
	/>
{:else}
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<span
		{...textProps}
		class={cn('parasol-inline-edit-text block truncate', quiet && 'cursor-text', !value && !children && 'text-muted-foreground', cls)}
		onpointerdowncapture={quiet ? caretAt : undefined}
		onclick={quiet ? () => (editing = true) : undefined}
	>
		{#if children}{@render children()}{:else}{value || placeholder}{/if}
	</span>
{/if}

<style>
	/* focus-ok: the quiet field is the text itself; the caret blinking in it is the focus. */
	:global(.parasol-inline-edit-quiet) {
		outline: none;
		line-height: inherit;
		letter-spacing: inherit;
	}
</style>
