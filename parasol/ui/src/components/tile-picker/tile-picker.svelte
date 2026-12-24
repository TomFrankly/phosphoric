<!--
  A picker of looks by their picture: a trigger like the kit Select's (closed, it shows the
  current card's small picture and name) that opens a GalleryPicker of preview cards in groups.
  The search keeps focus and the cards are its listbox: ↑ ↓ to the nearest card above or below,
  ← → in reading order, typing filters, ↵ picks. A pick applies and the picker stays open, so
  looks can be compared (`closeOnPick` to close); Escape clears the search, then closes, with
  focus back on the trigger.

    <TilePicker label="Record look" {groups} value={look} key={(l) => l.id} name={(l) => l.name}
      onpick={(l) => (look = l.id)}>
      {#snippet preview(l)}<img src={l.thumb} alt="" />{/snippet}
    </TilePicker>

  `thumb` draws the trigger's picture when the card's preview doesn't shrink well (default: the
  preview, scaled down). For cards whose picture is an icon (a layout's), `thumbIcon` names that
  icon instead: the trigger draws it at an icon's size beside the name, as a Select's, with no
  picture box. `locked`, `onlocked` and `footer` are GalleryPicker's.
-->
<script lang="ts" generics="T">
	import type { Snippet } from 'svelte'
	import * as Popover from '../popover'
	import ParasolIcon from '../../icon.svelte'
	import GalleryPicker from '../gallery-picker/gallery-picker.svelte'

	let {
		groups,
		value = null,
		key,
		name,
		icon,
		keywords,
		note,
		locked,
		onpick,
		onlocked,
		preview,
		thumb,
		thumbIcon,
		footer,
		label,
		noun = ['look', 'looks'],
		placeholder,
		noneLabel,
		columns = 2,
		open = $bindable(false),
		closeOnPick = false,
		fit = false,
		disabled = false,
		side = 'bottom',
		align = 'start',
		class: className = '',
		'data-testid': testid = 'tile-picker',
	}: {
		/** The cards in groups; a group with a label gets a heading. */
		groups: { id: string; label?: string; items: T[] }[]
		/** The key of the card in use: the trigger shows it, the picker opens on it. */
		value?: string | null
		/** A card's unique key: matched against `value`. */
		key: (item: T) => string
		/** A card's name: under the card, on the trigger and read out. */
		name: (item: T) => string
		/** A small icon before the name under the card. */
		icon?: (item: T) => string | undefined
		/** More words a search matches (the start of a word). */
		keywords?: (item: T) => string[] | undefined
		/** A note on the card, shown as an info mark with a tooltip (a theme's credit). */
		note?: (item: T) => string | undefined
		/** Faded with a lock; picking it calls `onlocked`. */
		locked?: (item: T) => boolean
		/** Called with the picked card. */
		onpick: (item: T) => void
		/** Called with a locked card when it's picked. */
		onlocked?: (item: T) => void
		/** A card's picture. */
		preview: Snippet<[T]>
		/** The trigger's small picture (default: the preview, scaled down). */
		thumb?: Snippet<[T]>
		/** The trigger's picture as an icon (for cards whose picture is one): drawn beside the name at an icon's size, in place of `thumb`'s picture box. */
		thumbIcon?: (item: T) => string | undefined
		/** Under the cards. */
		footer?: Snippet
		/** What is picked ("Record look"): the trigger's and the list's name. */
		label: string
		/** What a card is, one and many, for the count read out as the search narrows. Default: ['look', 'looks']. */
		noun?: [string, string]
		/** The search field's placeholder. Default: "Search" and the plural `noun`. */
		placeholder?: string
		/** What the trigger says when `value` is none of the cards (default "Choose a look"): "Custom" for a look changed after a preset. */
		noneLabel?: string
		/** Cards per row. Default: 2. */
		columns?: number
		/** The popover is open. Bindable. */
		open?: boolean
		/** Close once a card is picked (default: stay open to compare). */
		closeOnPick?: boolean
		/** Size the popover to its cards (up to its usual 30rem) instead of always 30rem: for a short list, such as a few layouts. */
		fit?: boolean
		/** Turns the trigger off. */
		disabled?: boolean
		/** Which side of the trigger the popover opens on. Default: 'bottom'. */
		side?: 'top' | 'right' | 'bottom' | 'left'
		/** Which edge of the trigger the popover lines up with. Default: 'start'. */
		align?: 'start' | 'center' | 'end'
		/** Classes added to the trigger. */
		class?: string
		/** Test id on the trigger; the popover and gallery get it with `-popup` and `-gallery` after it. Default: 'tile-picker'. */
		'data-testid'?: string
	} = $props()

	const current = $derived(groups.flatMap((g) => g.items).find((it) => key(it) === value))
	const currentIcon = $derived(current ? icon?.(current) : undefined)
	const currentThumbIcon = $derived(current ? thumbIcon?.(current) : undefined)
	const none = $derived(noneLabel ?? `Choose a ${noun[0]}`)
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<button {...props} type="button" class="parasol-tile-trigger parasol-focus {className}" data-icon-thumb={currentThumbIcon ? '' : undefined} aria-label="{label}: {current ? name(current) : (noneLabel ?? 'none')}" {disabled} data-testid={testid}>
				{#if current}
					{#if currentThumbIcon}
						<ParasolIcon name={currentThumbIcon} class="size-4 shrink-0 text-muted-foreground" />
					{:else}
						<span class="parasol-tile-thumb" aria-hidden="true">
							{#if thumb}{@render thumb(current)}{:else}<span class="parasol-tile-thumb-scale">{@render preview(current)}</span>{/if}
						</span>
					{/if}
					{#if currentIcon}<ParasolIcon name={currentIcon} class="size-3.5 shrink-0 text-muted-foreground" />{/if}
					<span class="parasol-tile-name">{name(current)}</span>
				{:else}
					<span class="parasol-tile-name" class:text-muted-foreground={noneLabel === undefined}>{none}</span>
				{/if}
				<ParasolIcon name="lucide:chevron-down" class="size-4 shrink-0 text-muted-foreground" />
			</button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content {side} {align} sideOffset={4} collisionPadding={8} class={["flex w-auto flex-col p-0", fit ? "max-h-[min(30rem,var(--bits-popover-content-available-height))]" : "h-[min(30rem,var(--bits-popover-content-available-height))]"]} data-testid="{testid}-popup">
		<GalleryPicker
			class={fit ? "" : "h-full"}
			{label}
			{noun}
			{groups}
			{key}
			{name}
			{icon}
			{keywords}
			{note}
			{locked}
			{onlocked}
			{placeholder}
			{columns}
			{preview}
			{footer}
			chosen={value}
			onpick={(it) => {
				onpick(it)
				if (closeOnPick) open = false
			}}
			data-testid="{testid}-gallery" />
	</Popover.Content>
</Popover.Root>

<style>
	/* The kit Select's trigger: same height, border, radius and padding (select-trigger.svelte). */
	.parasol-tile-trigger {
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		max-width: 100%;
		height: var(--parasol-space-8);
		padding: 0 var(--parasol-space-2) 0 var(--parasol-space-1);
		border: 1px solid var(--input);
		border-radius: var(--radius-lg, var(--parasol-radius-8));
		background: transparent;
		font-size: var(--parasol-type-body);
		white-space: nowrap;
		cursor: pointer;
		transition: background-color var(--parasol-duration-fast, 0.12s);
		@media (hover: hover) {
			&:hover {
				border-color: var(--input-hover);
			}
		}
		&[data-state='open'] {
			background: var(--parasol-tint-active);
		}
		&:disabled {
			cursor: not-allowed;
			opacity: 0.5;
		}
		/* An icon in place of the picture: the Select's start padding, as its icon has. */
		&[data-icon-thumb] {
			padding-inline-start: var(--parasol-space-2-5);
		}
	}
	.parasol-tile-thumb {
		position: relative;
		display: block;
		flex: none;
		width: 2.25rem;
		height: 1.5rem;
		overflow: hidden;
		border-radius: var(--parasol-radius-4);
	}
	/* The card's preview drawn at a card's width and shrunk to the thumb. */
	.parasol-tile-thumb-scale {
		position: absolute;
		top: 50%;
		left: 0;
		display: block;
		width: 9rem;
		transform: translateY(-50%) scale(0.25);
		transform-origin: left center;
	}
	.parasol-tile-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
