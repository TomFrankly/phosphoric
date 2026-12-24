<!--
  The search field that drives a ListPane, as its combobox (design rules 22, 25, 26, 32). It is the
  one way to search a list. Same look as SearchField (a magnifier and a borderless input in a
  subtle outline), plus:

  - combobox wiring: role, aria-controls, aria-activedescendant naming the list's selected row;
  - ↑ ↓ PageUp PageDown and ↵ go to the list (`list.keydown`), the caret stays in the field;
  - Esc clears the text, then lets the key through; a × shows only while there is text (rule 9);
  - `shortcut` (default "/") focuses it from anywhere outside a field, shown as a key chip while
    it's empty (rule 16).

    <ListSearch bind:value={query} list={pane} listId="inbox" activeIndex={i} label="Search mail" />

  It carries its own place in the column: the list's side edges (`--parasol-list-edge`, rule 37, so
  its sides line up with the rows) and half an inset of air above and below. Place it directly
  between ListHeader and ListPane with no wrapper, padding or gap of your own.

  `placeholder` is required and names what is searched ("Search by name or number", "Search
  mail"); a bare "Search" warns in dev (design rule 43).
-->
<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import { comboboxProps } from '../listbox-combobox'
	import ShortcutKeys from '../ShortcutKeys.svelte'
	import { shellTooltip } from './shellTooltip.svelte'

	let {
		value = $bindable(''),
		input = $bindable(null),
		placeholder,
		label,
		listId,
		activeIndex = -1,
		list,
		shortcut = '/',
	}: {
		/** The search text. Bindable; Esc clears it. */
		value?: string
		/** The input element (to focus it on entry, rule 32). */
		input?: HTMLInputElement | null
		/** What the field searches: "Search by name or number". Never a bare "Search". */
		placeholder: string
		/** The field's accessible name. Default: the placeholder. */
		label?: string
		/** The ListPane's `listId`. */
		listId: string
		/** The list's selected row index, or -1. */
		activeIndex?: number
		/** The ListPane (bind:this): its `keydown` takes the arrows and ↵. */
		list?: { keydown: (event: KeyboardEvent) => boolean } | null
		/** A key that focuses the field from outside any field; null for none. */
		shortcut?: string | null
	} = $props()

	$effect(() => {
		if (import.meta.env?.DEV && placeholder.trim().toLowerCase().replace(/[….]+$/, '') === 'search') {
			console.warn('ListSearch: placeholder "Search" does not say what it searches; use e.g. "Search by name or number" (design rule 43).')
		}
	})

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			if (!value || event.isComposing) return
			event.preventDefault()
			event.stopPropagation()
			value = ''
			return
		}
		list?.keydown(event)
	}

	function inField(el: EventTarget | null) {
		return el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
	}

	function onWindowKey(event: KeyboardEvent) {
		// A `/` something nearer took (a data view's own search, with focus in the view) stays theirs.
		if (!shortcut || event.defaultPrevented || event.key !== shortcut || event.metaKey || event.ctrlKey || event.altKey) return
		if (inField(event.target) || !input || input.closest('[inert]')) return
		event.preventDefault()
		input.focus()
		input.select()
	}
</script>

<svelte:window onkeydown={onWindowKey} />

<div class="parasol-search-row">
<label class="parasol-search">
	<ParasolIcon name="lucide:search" class="size-3.5" />
	<input
		type="search"
		bind:this={input}
		bind:value
		{placeholder}
		autocomplete="off"
		spellcheck="false"
		{...comboboxProps({ listId, activeIndex, label: label ?? placeholder })}
		{onkeydown}
	/>
	{#if value}
		<button
			type="button"
			class="parasol-search-clear"
			aria-label="Clear search"
			{@attach shellTooltip({ text: 'Clear', keys: 'esc' })}
			onpointerdown={(e) => e.preventDefault()}
			onclick={() => {
				value = ''
				input?.focus()
			}}
		>
			<ParasolIcon name="lucide:x" class="size-3.5" />
		</button>
	{:else if shortcut}<ShortcutKeys keys={shortcut} aria-hidden="true" {@attach shellTooltip({ text: 'Search from anywhere', keys: shortcut })} />{/if}
</label>
</div>

<style>
	.parasol-search-row {
		flex: none;
		/* The list below adds its own --parasol-list-edge-block, so the field is inset / 2 from the first row. */
		padding: calc(var(--parasol-inset) / 2) var(--parasol-list-edge-end) max(0px, calc(var(--parasol-inset) / 2 - var(--parasol-list-edge-block, 0px))) var(--parasol-list-edge);
	}
	.parasol-search {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		height: var(--parasol-control-h-md);
		padding: 0 0.375rem 0 0.5rem;
		/* A search field (design rule 8): no fill, a subtle line that darkens on hover, and on focus
		   the line alone turns to the 3:1 focus grey at 2px: no halo, no fill, no colour. */
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: var(--subtle-foreground);
		transition: border-color var(--parasol-duration-fast) ease-out;
		@media (hover: hover) {
			&:hover {
				border-color: var(--input-hover);
			}
		}
		&:focus-within {
			border-color: var(--input-focus);
			/* The second pixel of the 2px focus line, drawn inside so the text doesn't move. */
			box-shadow: inset 0 0 0 1px var(--input-focus);
		}
	}
	.parasol-search-clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--parasol-control-h-xs);
		height: var(--parasol-control-h-xs);
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		background: transparent;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		padding: 0;
		background: none;
		/* focus-ok: the label draws the text field's halo on :focus-within (rule 8) */
		outline: none;
		font: inherit;
		font-size: var(--parasol-type-body);
		color: var(--foreground);
		&::placeholder {
			color: var(--subtle-foreground);
		}
		&::-webkit-search-cancel-button {
			display: none;
		}
		/* iOS zooms into a field under 16px when it takes focus (rule 76). */
		@media (pointer: coarse) {
			font-size: max(1rem, var(--parasol-type-body));
		}
	}
</style>
