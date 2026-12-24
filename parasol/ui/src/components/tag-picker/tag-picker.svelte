<!--
  A find-or-add list of options, each drawn as a Tag in its hue: a find field on top (with the
  picked tags before it when several can be picked), the matching options under it with a tick on
  the picked ones, and an "Add <name>" row when what is typed is not an option yet. Use it to set
  a record's label, status or tags: in a table cell's editor, a Popover, a detail pane. For a
  plain list of text options use Combobox (@parasolui/ui/combobox); to pick a colour, HuePicker.

  The keys are the find field's: ↑ ↓ move the highlight, Enter picks (or adds), Backspace on an
  empty field removes the last picked tag (`multiple`), Esc and Tab finish. The part only reports:
  `onchange` when the picked ids change, `oncreate` for a new name, `onclose` when the person is
  done (and how), so its owner decides what to keep and when to shut it. It is the panel's content
  with its own surface; where it sits (a popover, over a cell) is the owner's.

    <TagPicker label="Labels" multiple options={labels} bind:value={picked}
      oncreate={(name) => addLabel(name)} onclose={() => (open = false)} />
-->
<script lang="ts" module>
	import type { Hue } from '@parasolui/tokens/hues'

	/** `note`: a muted word after the tag, saying what the row is when it isn't a plain option ("Group"). */
	export type TagOption = { id: string; label: string; hue?: Hue; note?: string }
	/** How the person finished: Enter on an empty find field (`multiple`), a key, or focus leaving. */
	export type TagPickerClose = 'enter' | 'escape' | 'tab' | 'shift-tab' | 'blur'
</script>

<script lang="ts">
	import type { Snippet } from 'svelte'
	import type { HTMLAttributes } from 'svelte/elements'
	import Tag from '../tag/tag.svelte'
	import ParasolIcon from '../../icon.svelte'
	import { pointerIntent } from '../../pointer-intent'
	import { hitArea } from '../button/button.variants'

	let field = $state<HTMLInputElement | null>(null)

	let {
		options,
		value = $bindable([]),
		multiple = false,
		label,
		placeholder,
		seed = '',
		query = $bindable(seed),
		autofocus = false,
		onchange,
		oncreate,
		onclose,
		footer,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'onchange' | 'onclose' | 'class'> & {
		/** What can be picked, in order. An option with no hue is gray. */
		options: readonly TagOption[]
		/** The picked ids (one at most unless `multiple`). Bindable. */
		value?: string[]
		/** Several can be picked: a pick toggles, and the picked tags sit before the find field. */
		multiple?: boolean
		/** The accessible name of the find field and the list ("Status options"). */
		label: string
		/** The find field's hint; "Find or add an option" when left out ("Find an option" with no `oncreate`). */
		placeholder?: string
		/** Text the find field starts with (the key that opened the picker). */
		seed?: string
		/** What's typed in the find field: an owner that closes the picker reads what was left there. Starts as `seed`. Bindable. */
		query?: string
		/** Put the focus in the find field when it appears. */
		autofocus?: boolean
		/** The picked ids after a pick: `[id]` when one can be picked, the toggled list when several. */
		onchange?: (ids: string[]) => void
		/** The typed name is not an option and the person chose "Add". Left out, no Add row is offered. */
		oncreate?: (label: string) => void
		/** The person is done; the owner keeps or drops the value and closes the picker. */
		onclose?: (reason: TagPickerClose) => void
		/** A last line under the list: a count, a link to edit the options. */
		footer?: Snippet
		/** Classes added to the picker's root element. */
		class?: string
	} = $props()

	// The find field is a combobox over the list, which is always shown: it names the
	// highlighted option with aria-activedescendant while focus stays in the field.
	const uid = $props.id()
	const listId = `${uid}-list`
	const optionId = (i: number) => `${uid}-option-${i}`

	let hi = $state(0)
	const needle = $derived(query.trim().toLowerCase())
	const matches = $derived(options.filter((o) => o.label.toLowerCase().includes(needle)))
	const canCreate = $derived(!!oncreate && !!needle && !matches.some((o) => o.label.toLowerCase() === needle))
	const items = $derived([...matches.map((o) => ({ id: o.id, label: o.label, hue: o.hue, note: o.note, create: false })), ...(canCreate ? [{ id: '', label: query.trim(), hue: undefined, note: undefined, create: true }] : [])])
	const byId = $derived(new Map(options.map((o) => [o.id, o])))

	function set(ids: string[]) {
		value = ids
		onchange?.(ids)
	}

	function choose(i: number) {
		const it = items[i]
		if (!it) return
		// The field empties after every pick or add, so the next name starts fresh.
		if (it.create) return (oncreate?.(it.label), (query = ''))
		if (!multiple) return set([it.id])
		set(value.includes(it.id) ? value.filter((x) => x !== it.id) : [...value, it.id])
		query = ''
	}

	function onkeydown(e: KeyboardEvent) {
		e.stopPropagation()
		if (e.isComposing) return
		// ↑ ↓ wrap at the ends, as the kit's other lists do.
		if (e.key === 'ArrowDown') (e.preventDefault(), items.length && (hi = (hi + 1) % items.length))
		else if (e.key === 'ArrowUp') (e.preventDefault(), items.length && (hi = (hi - 1 + items.length) % items.length))
		else if (e.key === 'Enter') {
			e.preventDefault()
			// With several to pick, Enter on an empty field means "that's all of them".
			if (items.length && (needle || !multiple)) choose(hi)
			else if (multiple) onclose?.('enter')
		} else if (e.key === 'Backspace' && !query && multiple && value.length) set(value.slice(0, -1))
		// Escape clears what's typed first (rules 9, 76), then closes.
		else if (e.key === 'Escape' && query) (e.preventDefault(), (query = ''))
		else if (e.key === 'Escape') (e.preventDefault(), onclose?.('escape'))
		// Tab is the owner's when it listens (a cell editor moves to the next cell); otherwise focus moves on as usual.
		else if (e.key === 'Tab' && onclose) (e.preventDefault(), onclose(e.shiftKey ? 'shift-tab' : 'tab'))
	}
	$effect(() => {
		void query
		hi = 0
	})

	function onfocusout(e: FocusEvent) {
		if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) return
		onclose?.('blur')
	}

	const focus = (el: HTMLInputElement) => {
		if (!autofocus) return
		// No scroll: a picker that floats over a value focuses before it's placed, and the page would jump to where it was.
		el.focus({ preventScroll: true })
		el.setSelectionRange(el.value.length, el.value.length)
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (focus leaving the whole part is what it listens for) -->
<div {...rest} class={['parasol-tag-picker', className]} data-slot="tag-picker" data-parasol-menu="" {onfocusout}>
	<div class="parasol-tag-picker-top">
		{#if multiple}
			{#each value as id (id)}
				{@const o = byId.get(id)}
				<Tag hue={o?.hue ?? 'gray'} label={o?.label ?? id} size="sm" />
			{/each}
		{/if}
		<input class="min-w-24" bind:this={field} bind:value={query} {@attach focus} {onkeydown} role="combobox" aria-expanded="true" aria-controls={listId} aria-autocomplete="list" aria-activedescendant={items[hi] ? optionId(hi) : undefined} placeholder={placeholder ?? (multiple && value.length ? (oncreate ? 'Find or add' : 'Find') : !oncreate ? 'Find an option' : options.length ? 'Find or add an option' : 'Add an option')} aria-label={label} />
		<!-- Always in the row (hidden while the field is empty), so it doesn't push the field onto a new line as you type. -->
		<button type="button" class={['parasol-tag-picker-clear', hitArea]} class:off={!query} aria-label="Clear search" aria-hidden={!query} tabindex={query ? undefined : -1} onpointerdown={(e) => e.preventDefault()} onclick={() => ((query = ''), field?.focus())}><ParasolIcon name="lucide:x" class="size-3.5" /></button>
	</div>
	<!-- The options take the click; the press doesn't take focus from the find field, so typing carries on. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<ul onpointerdown={(e) => e.preventDefault()} role="listbox" id={listId} aria-label={label} aria-multiselectable={multiple} class="max-h-56" {@attach pointerIntent({ onhover: (row) => (hi = Number(row.dataset.index)), resetOn: items })}>
		{#each items as it, i (it.create ? '+' + it.label : it.id)}
			<!-- svelte-ignore a11y_click_events_have_key_events (the keys are the find field's: ↑ ↓ Enter) -->
			<li role="option" id={optionId(i)} tabindex="-1" aria-selected={value.includes(it.id)} class:hi={i === hi} data-index={i} onclick={() => choose(i)}>
				{#if it.create}<span class="parasol-tag-picker-new">Add</span>{/if}
				<Tag hue={it.hue ?? 'gray'} label={it.label} size="sm" />
				{#if it.note}<span class="parasol-tag-picker-new">{it.note}</span>{/if}
				{#if value.includes(it.id)}<ParasolIcon name="lucide:check" class="parasol-tag-picker-tick size-4" aria-hidden="true" />{/if}
			</li>
		{/each}
		<!-- Nothing to pick: a line says what to do, so the list isn't a blank strip under the field. -->
		{#if !items.length}<li class="parasol-tag-picker-hint" role="presentation" data-testid="tag-picker-hint">{query ? 'No matches' : oncreate ? 'Type a name to add an option' : 'No options'}</li>{/if}
	</ul>
	{#if footer}<div class="parasol-tag-picker-foot">{@render footer()}</div>{/if}
</div>

<style>
	/* The menus' surface (menu.variants.ts, with the [data-parasol-menu] tokens it reads): their
	   background, edge, corners and shadow, so a theme that draws menus its own way (Neo-Brutal's
	   thick edge) draws this the same. */
	.parasol-tag-picker {
		background: var(--color-parasol-menu-bg);
		color: var(--foreground);
		border: var(--parasol-menu-border-width, 1px) solid var(--color-parasol-menu-border);
		border-radius: var(--parasol-menu-radius);
		box-shadow: var(--parasol-menu-shadow);
		padding: var(--parasol-space-1);
	}
	.parasol-tag-picker-clear {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--parasol-control-h-xs);
		height: var(--parasol-control-h-xs);
		margin-inline-start: auto;
		border: 0;
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		background: transparent;
		&.off {
			visibility: hidden;
		}
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	.parasol-tag-picker-top {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1);
		align-items: center;
		padding: var(--parasol-space-1);
		border-bottom: 1px solid var(--border);
	}
	.parasol-tag-picker-top input {
		flex: 1;
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		height: var(--parasol-space-6);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: var(--parasol-space-1) 0 0;
		overflow: hidden auto;
		overscroll-behavior-y: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-1) var(--parasol-space-1-5);
		min-width: 0;
		border-radius: var(--parasol-menu-item-radius, var(--parasol-radius-6));
		cursor: default;
	}
	/* A long name ends in an ellipsis inside the row; the tick keeps its room. */
	li > :global(.parasol-tag) {
		flex: 0 1 auto;
		min-width: 0;
	}
	li.parasol-tag-picker-hint {
		color: var(--muted-foreground);
	}
	li.hi {
		background: var(--color-parasol-menu-highlight);
	}
	.parasol-tag-picker-new {
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	li :global(.parasol-tag-picker-tick) {
		flex: none;
		margin-inline-start: auto;
		color: var(--muted-foreground);
	}
	.parasol-tag-picker-foot {
		margin-top: var(--parasol-space-1);
		padding-top: var(--parasol-space-1);
		border-top: 1px solid var(--border);
	}
</style>
