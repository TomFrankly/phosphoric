<!--
  An item's label / value pairs in a DetailPanel: labels in a narrow muted column, values
  beside them. Use it for any side pane's properties, not a grid of your own: below 24em the
  labels stack above their values. A field's value is text, or the `value` snippet gets the field (a badge, a link).

  A field can also be edited in place. `editable` makes its value a quiet button that asks to edit
  (`onedit`); while its key is `editing`, the `editor` snippet is drawn in its place, in a box an
  absolutely placed editor can sit over. `live` is for a value with controls of its own (a tick box,
  a link): it is never put in a button, and Edit is a small button beside it. When a key closes the
  editor (Esc, Enter) and leaves focus on nothing, the field's button takes it back.

  A value with text to copy shows a copy button at its right while the pointer is on the row or
  focus is in it, as Notion's properties do: `copy` is that text (left out, the value itself; ''
  for none). It sits over the end of the value, so nothing moves when it shows, and copies with the
  kit's CopyButton (its check is the confirmation). A row whose value is a button (editable) keeps
  one Tab stop: there ⌘C (Ctrl+C) copies the value, through the same button, and the copy button
  itself is left out of the Tab order. A read-only row's copy button is its Tab stop.
  `copyButtons={false}` turns them off for one list; the kit host's `copyButtons` for the whole app.

  The `label` snippet, given, draws each label in place of its icon and text (a property name that
  opens the property's settings, as Notion's do).

      let editing = $state<string | null>(null)
      const fields: DetailField[] = [
          { key: 'name', label: 'Name', icon: 'lucide:type', value: name, editable: true, empty: !name },
          { key: 'done', label: 'Done', icon: 'lucide:square-check', live: true },
          { key: 'site', label: 'Site', value: site, live: true, editable: true },
      ]

      <DetailFields {fields} {editing} onedit={(f) => (editing = f.key ?? null)}>
          {#snippet value(f)}{#if f.key === 'done'}<Switch bind:checked={done} />{:else}{f.value}{/if}{/snippet}
          {#snippet editor(f)}<Input bind:value={name} onblur={() => (editing = null)} />{/snippet}
      </DetailFields>
-->
<script lang="ts" module>
	import type { IconName } from '../icons'

	export type DetailField = {
		label: string
		value?: string
		/** Tells two rows with one label apart, names the row for `editing`, and is the value's `data-field`. */
		key?: string
		/** The value is a slug from data (`special-attack`), shown as words. */
		slug?: boolean
		/** An icon before the label (the property's type). */
		icon?: IconName
		/** The value can be edited: it is a button that calls `onedit`, or, when `live`, an Edit button sits beside it. */
		editable?: boolean
		/** The value has controls of its own (a tick box, a link), so it is never wrapped in a button. */
		live?: boolean
		/** An amber dot on the value: it differs from its default (typed over a formula). */
		marked?: boolean
		/** There is no value: a muted "Empty" is shown in place of the value. */
		empty?: boolean
		/** The `data-testid` of the button that starts editing. */
		testid?: string
		/** The text its copy button copies. Left out: `value` (as shown, for a slug). '': no copy button. */
		copy?: string
	}
</script>

<script lang="ts" generics="T extends DetailField = DetailField">
	import { untrack, type Snippet } from 'svelte'
	import { Button } from '../components/button'
	import { CopyButton } from '../components/copy-button'
	import { kitHost } from '../host'
	import { humanize } from '../humanize'
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from './shellTooltip.svelte'

	let {
		fields,
		value,
		title,
		editing = null,
		onedit,
		editor,
		label,
		copyButtons = true,
	}: {
		/** The label / value pairs, in order. */
		fields: T[]
		/** Draws a field's value (a badge, a link) in place of its text. */
		value?: Snippet<[T]>
		/** A heading above the list ("Address"). */
		title?: string
		/** The key of the field being edited: its value is replaced by the `editor` snippet. */
		editing?: string | null
		/** An editable field's value, or a live field's Edit button, was pressed. */
		onedit?: (field: T) => void
		/** Draws the editor of the field being edited, in a relatively positioned box the size of the value. */
		editor?: Snippet<[T]>
		/** Draws a label (its icon and text) in place of the default. */
		label?: Snippet<[T]>
		/** A copy button at the right of each value with text to copy, on hover or focus (Notion's). */
		copyButtons?: boolean
	} = $props()

	const copying = $derived(copyButtons && (kitHost().copyButtons?.() ?? true))
	/** What a field's copy button copies: its own `copy`, or its value as shown; '' when there is none. */
	const copyOf = (f: T): string => (!copying || f.empty ? '' : (f.copy ?? (!f.value ? '' : f.slug ? humanize(f.value) : f.value)))

	/** ⌘C (Ctrl+C) on a row's value with no text selected copies the value, through its copy button. */
	function copyKey(e: KeyboardEvent): void {
		if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'c') return
		const from = e.target as HTMLElement
		if (from.closest('input, textarea, [contenteditable=""], [contenteditable="true"], .parasol-fields-edit')) return
		if (!(document.getSelection()?.isCollapsed ?? true)) return
		const button = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(':scope > .parasol-fields-copy [data-copy-button], :scope .parasol-fields-live > .parasol-fields-copy [data-copy-button]')
		if (!button) return
		e.preventDefault()
		button.click()
	}

	/** A list with anything to edit insets every value by the button's padding, so the values line up. */
	const edits = $derived(fields.some((f) => f.editable || f.live))

	// When a key closes a field's editor (Esc, Enter) and focus is left on nothing, the field's button
	// takes it, so a keyboard user carries on from where they were. Only then: a press with the
	// pointer keeps the focus it chose (another field, the page), so the last thing done must be a key.
	// It looks at once (before a dialog's focus trap picks a control of its own) and again a frame
	// later, for an editor that takes a moment to go.
	let list = $state<HTMLElement>()
	let byKey = false
	$effect(() => {
		const key = (): void => void (byKey = true)
		const press = (): void => void (byKey = false)
		document.addEventListener('keydown', key, true)
		document.addEventListener('pointerdown', press, true)
		return () => {
			document.removeEventListener('keydown', key, true)
			document.removeEventListener('pointerdown', press, true)
		}
	})
	let was: string | null = null
	$effect(() => {
		const closed = editing == null ? was : null
		was = editing
		if (closed == null || !byKey) return
		const back = (): void => {
			const a = document.activeElement
			if (!byKey || !list || (a && a !== document.body && a.isConnected)) return
			const at = fields.findIndex((f) => (f.key ?? f.label) === closed)
			list.querySelectorAll(':scope > dd')[at]?.querySelector<HTMLElement>('[data-parasol-field], .parasol-fields-live-edit')?.focus()
		}
		untrack(back)
		const frame = requestAnimationFrame(back)
		return () => cancelAnimationFrame(frame)
	})
</script>

{#snippet copier(field: DetailField, text: string)}
	<!-- Out of the Tab order where the row's value is a button (⌘C copies there); a read-only row's one stop. -->
	<span class="parasol-fields-copy">
		<CopyButton {text} variant="outline" size="icon-xs" class="parasol-fields-copy-button rounded-lg" aria-label="Copy {field.label}" tabindex={field.editable ? -1 : undefined} data-testid={field.key ? `copy-${field.key}` : undefined} />
	</span>
{/snippet}

{#snippet shown(field: T)}
	{#if field.empty}<span class="parasol-fields-empty">Empty</span>{:else if value}{@render value(field)}{:else if field.value === undefined}—{:else if field.slug}{humanize(field.value)}{:else}{field.value}{/if}
{/snippet}

<div class="parasol-fields" data-field-list>
	{#if title}<h3 class="parasol-fields-title">{title}</h3>{/if}
	<dl class:edits bind:this={list}>
		{#each fields as field (field.key ?? field.label)}
			{@const id = field.key ?? field.label}
			<dt>{#if label}{@render label(field)}{:else if field.icon}<ParasolIcon name={field.icon} class="size-3.5 shrink-0 opacity-60" /><span class="parasol-fields-label">{field.label}</span>{:else}{field.label}{/if}</dt>
			{@const copyText = editor && editing === id ? '' : copyOf(field)}
			<!-- ⌘C reaches the row from its value's button, link or Edit, which take the focus. -->
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<dd class:marked={field.marked} class:copies={!!copyText} data-field={field.key} onkeydown={copyText ? copyKey : undefined}>
				{#if editor && editing === id}
					<div class="parasol-fields-edit">{@render editor(field)}</div>
				{:else if field.live}
					<!-- The value has its own controls, so it can't sit in a button (no nested buttons): Edit sits beside it. -->
					<div class="parasol-fields-live">
						{@render shown(field)}
						{#if copyText}{@render copier(field, copyText)}{/if}
						{#if field.editable}
							<Button variant="ghost" size="icon-xs" class="parasol-fields-live-edit text-muted-foreground" aria-label="Edit {field.label}" onclick={() => onedit?.(field)} data-testid={field.testid} {@attach shellTooltip({ text: `Edit ${field.label}` })}><ParasolIcon name="lucide:pencil" /></Button>
						{/if}
					</div>
				{:else if field.editable}
					<Button variant="ghost" size="sm" class="parasol-fields-button" onclick={() => onedit?.(field)} data-testid={field.testid} data-parasol-field>{@render shown(field)}</Button>
				{:else if edits}
					<div class="parasol-fields-plain">{@render shown(field)}</div>
				{:else}
					{@render shown(field)}
				{/if}
				{#if copyText && !field.live}{@render copier(field, copyText)}{/if}
			</dd>
		{/each}
	</dl>
</div>

<style>
	/* A container, so the list can stack when it is narrow for its text (below). */
	.parasol-fields {
		margin-top: var(--parasol-section-gap);
		container: parasol-fields / inline-size;
	}
	/* First in its pane there is nothing above to set it off from: the pane's own padding is the gap. */
	.parasol-fields:first-child {
		margin-top: 0;
	}
	/* With no title of its own, a list right after another field list (PageProperties, another
	   DetailFields) carries it on, a row's gap below it, instead of starting a new section. */
	:global([data-field-list]) + .parasol-fields:not(:has(> .parasol-fields-title)) {
		margin-top: calc(var(--parasol-space-2) - var(--parasol-space-1));
	}
	.parasol-fields-title {
		margin: 0 0 0.5rem;
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		color: var(--subtle-foreground);
	}
	dl {
		display: grid;
		grid-template-columns: minmax(6rem, max-content) minmax(0, 1fr);
		column-gap: var(--parasol-gap);
		row-gap: 0.125rem;
		margin: 0;
	}
	/* Inside a DetailFieldsGroup the lists share the group's two columns, so every list's labels are
	   one width (the longest label of them all). The group is the container then: a list that is a
	   container of its own can't lend its labels' width to the group's column. */
	:global(.parasol-fields-group-grid) > .parasol-fields {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		container: none;
	}
	:global(.parasol-fields-group-grid) > .parasol-fields > :is(.parasol-fields-title, dl) {
		grid-column: 1 / -1;
	}
	:global(.parasol-fields-group-grid) > .parasol-fields > dl {
		grid-template-columns: subgrid;
	}
	dt,
	dd {
		display: flex;
		align-items: center;
		min-height: var(--parasol-row-h); /* the same row as MeterList's (rule 46) */
		margin: 0;
		min-width: 0;
	}
	dt {
		gap: var(--parasol-space-1-5);
		color: var(--muted-foreground);
	}
	dd {
		position: relative;
		color: var(--foreground);
		overflow-wrap: anywhere;
	}
	/* A label wraps, never ends in "…" (flourish 45: a label is the one thing that must stay whole). */
	.parasol-fields-label {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	/* A blank value is a placeholder, a step quieter than the labels (Notion's faint "Empty"), so it
	   can't be read as data. */
	.parasol-fields-empty {
		color: var(--subtle-foreground);
	}
	/* Narrow for its text (under 24em of it: 336px at 14px, so a 360px pane with its padding; 312px at
	   13px), each value drops under its label, at full width, Notion's narrow panel, instead of the
	   label column taking half the row and a date wrapping over three lines. It also
	   survives 200% text (flourish 45, WCAG 1.4.4 and 1.4.10): the em grows with the text, so 200%
	   text stacks a list up to 672px wide. DetailFieldsGroup asks the same question. */
	@container parasol-fields (max-width: 24em) {
		dl,
		:global(.parasol-fields-group-grid) > .parasol-fields > dl {
			grid-template-columns: minmax(0, 1fr);
		}
		dt {
			min-height: 0;
			padding-top: var(--parasol-space-1);
		}
		/* Each property is a block of its own, apart from the next (Notion's narrow panel), and a
		   section's heading stands as far from its first property. */
		dd + dt {
			margin-top: var(--parasol-space-2);
		}
		.parasol-fields-title {
			margin-bottom: var(--parasol-space-4);
		}
		/* The value starts where its label's icon does (Notion's): a value button, a plain or live
		   value and the editor that replaces them reach back over their own inline padding, so their
		   text, chip or tick box sits on the label's edge and their hover, focus and editing face
		   reaches out into the gutter instead of pushing the content in. */
		dd :global(.parasol-fields-button),
		.parasol-fields-plain,
		.parasol-fields-live,
		.parasol-fields-edit {
			margin-inline-start: calc(-1 * var(--parasol-space-2));
		}
		/* That face already reaches into the gutter, so its focus ring is drawn just inside it: a
		   pane's narrow padding can't clip it. */
		dd :global(.parasol-fields-button.parasol-fields-button:focus-visible) {
			outline-offset: -2px;
		}
	}
	/* A list that can be edited: a label stays on its value's first line when the value wraps. */
	dl.edits dt {
		align-self: start;
	}
	dd.marked::after {
		content: '';
		position: absolute;
		top: var(--parasol-space-1);
		right: var(--parasol-space-1);
		width: var(--parasol-space-1-5);
		height: var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-full);
		background: var(--parasol-hue-amber);
		pointer-events: none;
	}
	/* The value as a button: the row's height, the value's own type, wrapping like the text it replaces. */
	dd :global(.parasol-fields-button) {
		flex: 1;
		justify-content: flex-start;
		min-width: 0;
		height: auto;
		min-height: var(--parasol-row-h);
		padding: var(--parasol-space-1) var(--parasol-space-2);
		font: inherit;
		text-align: start;
		white-space: normal;
		overflow-wrap: anywhere;
	}
	.parasol-fields-plain,
	.parasol-fields-live {
		flex: 1;
		min-width: 0;
		padding: var(--parasol-space-1) var(--parasol-space-2);
	}
	.parasol-fields-live {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
	}
	.parasol-fields-live :global(.parasol-fields-live-edit) {
		margin-left: auto;
		opacity: 0;
	}
	/*
	 * The copy button (Notion's): over the right end of the value, centred on its first line, so the
	 * row doesn't move when it shows. Hidden, it takes no clicks; the value under it does. In a value
	 * with controls of its own it is one of them, before Edit. It stays while it shows its check.
	 */
	.parasol-fields-copy {
		display: flex;
		opacity: 0;
		pointer-events: none;
	}
	dd > .parasol-fields-copy {
		position: absolute;
		right: var(--parasol-space-1);
		top: calc(var(--parasol-row-h) / 2);
		translate: 0 -50%;
	}
	.parasol-fields-live > .parasol-fields-copy {
		margin-left: auto;
	}
	.parasol-fields-live > .parasol-fields-copy + :global(.parasol-fields-live-edit) {
		margin-left: 0;
	}
	/* A solid face, so the value under it doesn't show through (as the table's Open button). A field's
	   rounded rectangle (`rounded-lg`, the kit's --radius-lg): Notion's shape. */
	.parasol-fields-copy :global(.parasol-fields-copy-button.parasol-fields-copy-button) {
		background: var(--background);
	}
	@media (hover: hover) {
		.parasol-fields-copy :global(.parasol-fields-copy-button.parasol-fields-copy-button:hover) {
			background: color-mix(in oklab, var(--foreground) 8%, var(--background));
		}
	}
	dd:hover > .parasol-fields-copy,
	dd:focus-within > .parasol-fields-copy,
	dd:hover .parasol-fields-live > .parasol-fields-copy,
	dd:focus-within .parasol-fields-live > .parasol-fields-copy,
	.parasol-fields-copy:has(:global([data-copy-morph='copied'])) {
		opacity: 1;
		pointer-events: auto;
	}
	dd:hover :global(.parasol-fields-live-edit),
	.parasol-fields-live:focus-within :global(.parasol-fields-live-edit) {
		opacity: 1;
	}
	@media (hover: none) {
		.parasol-fields-live :global(.parasol-fields-live-edit) {
			opacity: 1;
		}
	}
	/*
	 * Where the caller's editor goes: it can fill the box (position: absolute; inset: 0) or sit in it.
	 * The box is exactly the value button it replaces (its line, padding and border), so the row keeps
	 * its height when editing starts. `--parasol-edit-pad-y` tells an editor where the button's text sat,
	 * so the text doesn't move either (CellEditor reads it).
	 */
	.parasol-fields-edit {
		--parasol-edit-pad-y: calc(var(--parasol-space-1) + 1px);
		position: relative;
		flex: 1;
		min-width: 0;
		min-height: calc(1lh + 2 * var(--parasol-edit-pad-y));
		border-radius: var(--parasol-radius-4);
		background: var(--background);
	}
</style>
