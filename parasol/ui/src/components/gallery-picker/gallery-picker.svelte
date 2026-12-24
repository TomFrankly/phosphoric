<!--
  A search field over a scrolling gallery of preview cards in groups, two columns by default: pick
  one thing by how it looks (a theme, a template, a cover). ThemePicker (@parasolui/ui/theme-picker) is
  this with each theme's preview. For a plain list of text options use Combobox; to pick a colour,
  HuePicker.

  A combobox: focus stays in the search field, the cards are a listbox and the field names the
  active card. One highlight shared by pointer and keyboard; the pointer takes it only after a
  real move (pointerIntent), an arrow key adds the focus ring. Typing filters by name and keywords,
  scrolls to the top and highlights the first match; ↑ ↓ move to the nearest card above or below,
  ← → in reading order once the caret is at that end of the text, Page Up/Down jump, Enter picks,
  Escape clears the search (on an empty search it goes on to the host, which closes). A pick calls
  `onpick` and the picker stays open, so picks can be compared; its owner decides when to close.

    <GalleryPicker label="Template" noun={['template', 'templates']} {groups} chosen={current}
      key={(t) => t.id} name={(t) => t.name} onpick={(t) => use(t)}>
      {#snippet preview(t)}<img src={t.thumb} alt="" />{/snippet}
    </GalleryPicker>

  Give it a height (a Popover with a max height, a pane): the cards scroll under the search.
  TilePicker (@parasolui/ui/tile-picker) is this behind a select-like trigger.

  A `locked` card (a Pro look for a free user) is faded with a lock; picking it calls `onlocked`,
  not `onpick`, and `footer` (under the cards) can say why. `onback` is for a picker inside a
  menu: ← on a card in the first column and Escape on an empty search call it.

  For a remote search (the picture picker's sources) bind `query`, set `filter={false}` and pass
  the results as `groups`; `busy` marks the list while they load and `empty` says what to show
  when there are none (loading, an error, no results). `lead` goes in the search field before
  the text (the picture picker's source chip). `names={false}` draws bare cards, their name read
  out only. `cardMenu` is a card's own ⋯ menu, top right, shown on hover and on the active card:
  for the pointer only (a listbox holds only options), so pass `onmenu` too, which the context-menu
  key or Shift+F10 calls for the active card, to open the same menu from the keyboard. `onlook` is
  Look closer, which Space runs on the active card once the arrows have moved to it.
-->
<script lang="ts" generics="T">
	import { tick, type Snippet } from 'svelte'
	import ParasolIcon from '../../icon.svelte'
	import { pointerIntent } from '../../pointer-intent'
	import { hitArea } from '../button/button.variants'
	import { listFade, revealRow } from '../../list-fade'
	import { viewport } from '../../viewport.svelte'
	import { announce } from '../../announce'
	import { comboboxProps, optionId, optionProps } from '../../listbox-combobox'
	import { isContextMenuKey } from '../context-menu'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'

	let {
		groups,
		key,
		name,
		fullName,
		icon,
		keywords,
		note,
		locked,
		chosen = null,
		onpick,
		onlocked,
		onback,
		footer,
		preview,
		label,
		noun = ['item', 'items'],
		placeholder,
		searchLabel,
		columns = 2,
		autofocus = true,
		query = $bindable(''),
		filter = true,
		busy = false,
		names = true,
		lead,
		cardMenu,
		onlook,
		onmenu,
		empty,
		class: className = '',
		'data-testid': testid,
	}: {
		/** The cards in groups; a group with a label gets a heading. */
		groups: { id: string; label?: string; items: T[] }[]
		/** A card's unique key, matched against `chosen`. */
		key: (item: T) => string
		/** A card's name, shown under it and searched. */
		name: (item: T) => string
		/** The name heard and searched when the card shows a shorter one under its group's heading
		 * ("High Contrast Light" for the card "Light"). Defaults to `name`. */
		fullName?: (item: T) => string
		/** A small icon before the name under the card. */
		icon?: (item: T) => string | undefined
		/** More words a search matches (the start of a word). */
		keywords?: (item: T) => string[] | undefined
		/** A note on the card, shown as an info mark with a tooltip (a theme's credit). */
		note?: (item: T) => string | undefined
		/** Faded with a lock; picking it calls `onlocked`. */
		locked?: (item: T) => boolean
		/** The key of the card that is in use: marked as chosen, and active when the picker opens. */
		chosen?: string | null
		/** Called with the card that was picked. */
		onpick: (item: T) => void
		/** A pick of a locked card. */
		onlocked?: (item: T) => void
		/** ← on the first column, and Escape on an empty search: back to the host's menu. Without it those keys go on to the host. */
		onback?: () => void
		/** Under the cards (why some are locked, an upgrade card). */
		footer?: Snippet
		/** The card's picture. */
		preview: Snippet<[T]>
		/** The gallery's name ("Theme"): the listbox's label. */
		label: string
		/** What a card is, one and many, for the count read out as the search narrows. */
		noun?: [string, string]
		/** The search field's placeholder. Default: "Search" and the plural `noun`. */
		placeholder?: string
		/** The search field's name for screen readers when the placeholder doesn't say what it searches ("Search Wikimedia Commons"). Defaults to the placeholder. */
		searchLabel?: string
		/** Cards per row. Default: 2. */
		columns?: number
		/** Focuses the search field when the picker appears. Default: true. */
		autofocus?: boolean
		/** The search text. */
		query?: string
		/** Filter `groups` by the search; false when the owner searches (a remote source) and passes the results. */
		filter?: boolean
		/** The results are loading. */
		busy?: boolean
		/** Names under the cards; false for bare pictures (the name is still read out). */
		names?: boolean
		/** In the search field, before the text (a source chip). */
		lead?: Snippet
		/** A card's own ⋯ menu, top right: shown on hover and on the active card. Pointer only: pair it with `onmenu`. */
		cardMenu?: Snippet<[T]>
		/** Opens the active card's menu from the keyboard: the context-menu key or Shift+F10 in the search field. */
		onmenu?: (item: T, card: HTMLElement) => void
		/** Look closer: Space on the active card, once the arrows have moved to it. */
		onlook?: (item: T, card: HTMLElement) => void
		/** What shows when no card does; default "No … match". */
		empty?: Snippet
		/** Classes added to the root element. */
		class?: string
		/** A test ID on the root element. */
		'data-testid'?: string
	} = $props()

	const uid = $props.id()
	const listId = `${uid}-cards`

	let active = $state(-1)
	/** The last move came from the keyboard: the active card shows the focus ring. */
	let keyboard = $state(false)
	let input = $state<HTMLInputElement | null>(null)
	let scroller = $state<HTMLElement | null>(null)

	const heard = (it: T) => fullName?.(it) ?? name(it)
	const matches = (it: T, q: string) => !filter || !q || heard(it).toLowerCase().includes(q) || (keywords?.(it) ?? []).some((w) => w.toLowerCase().startsWith(q))
	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase()
		let index = 0
		return groups
			.map((g) => ({ ...g, cards: g.items.filter((it) => matches(it, q)).map((item) => ({ item, index: index++ })) }))
			.filter((g) => g.cards.length > 0)
	})
	const cards = $derived(shown.flatMap((g) => g.cards))

	// Open on the chosen card; typing starts over at the top, on the first match.
	let lastQuery: string | undefined
	$effect(() => {
		const q = query.trim()
		const n = cards.length
		if (lastQuery === undefined) {
			lastQuery = q
			active = Math.max(0, cards.findIndex((c) => key(c.item) === chosen))
			keyboard = false
			void tick().then(reveal)
			return
		}
		if (q === lastQuery) return
		lastQuery = q
		active = n ? 0 : -1
		keyboard = false
		if (scroller) scroller.scrollTop = 0
		// The count, once typing pauses (a remote search's owner says it when its results come).
		if (!filter) return
		const t = setTimeout(() => announce(n ? `${n} ${n === 1 ? noun[0] : noun[1]}` : `No ${noun[1]}`), 350)
		return () => clearTimeout(t)
	})

	$effect(() => {
		// A finger's tap would raise the keyboard over the picker: it waits for one in the field.
		if (!input || !autofocus || matchMedia('(pointer: coarse)').matches) return
		const frame = requestAnimationFrame(() => input?.focus({ preventScroll: true }))
		return () => cancelAnimationFrame(frame)
	})

	/**
	 * On a phone, every card made before the picker shows holds it up. It opens with the cards that fit
	 * the screen (down to the chosen one), and the rest follow once it has opened.
	 */
	const FIRST_CARDS = 14
	const OPENED_MS = 450
	let drawn = $state(viewport.phone ? FIRST_CARDS : Infinity)
	const groupsNow = $derived.by(() => {
		if (drawn === Infinity || query) return shown
		const to = Math.max(drawn, cards.findIndex((c) => key(c.item) === chosen) + FIRST_CARDS / 2)
		return shown.map((g) => ({ ...g, cards: g.cards.filter((c) => c.index < to) })).filter((g) => g.cards.length > 0)
	})
	$effect(() => {
		if (drawn === Infinity) return
		const timer = setTimeout(() => (drawn = Infinity), OPENED_MS)
		return () => clearTimeout(timer)
	})

	const cardEls = () => [...(scroller?.querySelectorAll<HTMLElement>('[data-gallery-card]') ?? [])]

	function reveal() {
		if (!scroller || active < 0) return
		revealRow(scroller, scroller.querySelector(`#${CSS.escape(optionId(listId, active))}`), '[role="option"]')
	}

	function moveTo(i: number) {
		if (i < 0 || i >= cards.length) return
		drawn = Infinity
		active = i
		keyboard = true
		void tick().then(reveal)
	}

	/** The card nearest above or below. */
	function nearest(from: number, dir: 'up' | 'down'): number {
		const els = cardEls()
		const here = els[from]?.getBoundingClientRect()
		if (!here) return from
		const mid = here.left + here.width / 2
		let best = from
		let bestScore = Infinity
		els.forEach((el, i) => {
			if (i === from) return
			const r = el.getBoundingClientRect()
			const dy = dir === 'down' ? r.top - here.bottom + 1 : here.top - r.bottom + 1
			if (dy < 0) return
			const score = dy * 1000 + Math.abs(r.left + r.width / 2 - mid)
			if (score < bestScore) [bestScore, best] = [score, i]
		})
		return best
	}

	/** Whether the card at `i` starts its row (nothing on its left in the same row). */
	function firstColumn(i: number): boolean {
		const els = cardEls()
		const here = els[i]?.getBoundingClientRect()
		const prev = els[i - 1]?.getBoundingClientRect()
		return !here || !prev || Math.abs(prev.top - here.top) > 2 || prev.left >= here.left
	}

	function pick(i: number) {
		const c = cards[i]
		if (!c) return
		active = i
		if (locked?.(c.item)) onlocked?.(c.item)
		else onpick(c.item)
	}

	function onkeydown(e: KeyboardEvent) {
		if (onmenu && isContextMenuKey(e)) {
			const c = cards[active]
			const el = c && scroller?.querySelector<HTMLElement>(`#${CSS.escape(optionId(listId, active))}`)
			if (!c || !el) return
			e.preventDefault()
			e.stopPropagation()
			onmenu(c.item, el)
			return
		}
		if (e.altKey || e.ctrlKey || e.metaKey) return
		const el = e.currentTarget as HTMLInputElement
		const caret = el.selectionStart === el.selectionEnd ? el.selectionStart : null
		const handled = () => {
			e.preventDefault()
			e.stopPropagation()
		}
		switch (e.key) {
			case 'ArrowDown':
			case 'ArrowUp':
				handled()
				moveTo(active < 0 ? 0 : nearest(active, e.key === 'ArrowDown' ? 'down' : 'up'))
				return
			case 'ArrowRight':
				if (caret !== el.value.length) return
				handled()
				moveTo(active + 1)
				return
			case 'ArrowLeft':
				if (caret !== 0) return
				if (active > 0 && !firstColumn(active)) {
					handled()
					moveTo(active - 1)
				} else if (onback) {
					handled()
					onback()
				} else if (active > 0) {
					handled()
					moveTo(active - 1)
				}
				return
			case 'PageDown':
			case 'PageUp':
				handled()
				moveTo(Math.max(0, Math.min(cards.length - 1, active + (e.key === 'PageDown' ? columns * 3 : -columns * 3))))
				return
			case 'Enter':
				handled()
				pick(active)
				return
			case ' ': {
				const c = cards[active]
				const el = c && scroller?.querySelector<HTMLElement>(`#${CSS.escape(optionId(listId, active))}`)
				if (!onlook || !keyboard || !c || !el) return
				handled()
				onlook(c.item, el)
				return
			}
			case 'Escape':
				if (query) {
					handled()
					query = ''
				} else if (onback) {
					handled()
					onback()
				}
				return
		}
	}
</script>

<div class="parasol-gallery-picker {className}" style:--columns={columns} data-testid={testid}>
	<div class="parasol-gallery-search">
		<div class="parasol-gallery-field">
			{#if lead}{@render lead()}{/if}
			<label class="parasol-gallery-text">
			<ParasolIcon name="lucide:search" class="size-3.5 shrink-0 text-muted-foreground" />
			<!-- focus-ok: the field's own border and halo show focus (the label's focus-within) -->
			<input bind:this={input} bind:value={query} type="search" autocomplete="off" spellcheck="false" placeholder={placeholder ?? `Search ${noun[1]}`} {...comboboxProps({ listId, activeIndex: active, label: searchLabel ?? placeholder ?? `Search ${noun[1]}` })} data-testid="gallery-search" {onkeydown} />
			{#if query}
				<button type="button" class={['parasol-gallery-clear parasol-focus', hitArea]} aria-label="Clear the search" onclick={() => ((query = ''), input?.focus())}><ParasolIcon name="lucide:x" class="size-3.5" /></button>
			{/if}
			</label>
		</div>
	</div>
	<!-- focus-ok: the active card is the cursor (aria-activedescendant) and gets the ring while keys drive -->
	<div
		bind:this={scroller}
		id={listId}
		role="listbox"
		tabindex="-1"
		aria-label={label}
		aria-busy={busy || undefined}
		class="parasol-gallery-list"
		{@attach listFade()}
		{@attach pointerIntent({
			resetOn: query,
			onhover: (el) => {
				active = Number(el.dataset.index)
				keyboard = false
			},
		})}>
		{#each groupsNow as group (group.id)}
			<div role="group" aria-labelledby={group.label ? `${uid}-${group.id}` : undefined} aria-label={group.label ? undefined : label}>
				{#if group.label}<div id="{uid}-{group.id}" class="parasol-gallery-heading">{group.label}</div>{/if}
				<div class="parasol-gallery-grid">
					{#each group.cards as c (key(c.item))}
						{@const isChosen = chosen === key(c.item)}
						{@const lit = c.index === active}
						{@const i = icon?.(c.item)}
						{@const n = note?.(c.item)}
						{@const isLocked = locked?.(c.item) ?? false}
						<div class="parasol-gallery-cell">
							<!-- Keys are handled in the search field (aria-activedescendant); cards take the pointer. -->
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<div
								{...optionProps(listId, c.index, { selected: lit })}
								tabindex="-1"
								aria-current={isChosen || undefined}
								aria-label={n || isLocked || !names || heard(c.item) !== name(c.item) ? [heard(c.item), isLocked && 'locked', n].filter(Boolean).join(', ') : undefined}
								class="parasol-gallery-card"
								class:locked={isLocked}
								class:chosen={isChosen}
								class:lit
								class:ring={lit && keyboard}
								data-index={c.index}
								data-gallery-card={key(c.item)}
								onpointerdown={(e) => e.preventDefault()}
								onclick={() => pick(c.index)}>
								<span class="parasol-gallery-preview" aria-hidden="true">{@render preview(c.item)}</span>
								{#if names}
									<span class="parasol-gallery-name">
										{#if i}<ParasolIcon name={i} class="size-3 shrink-0" />{/if}
										<span class="min-w-0 break-words">{name(c.item)}</span>
										{#if isLocked}<ParasolIcon name="lucide:lock" class="ml-auto size-3 shrink-0" />{/if}
									</span>
								{/if}
							</div>
							<!-- For the pointer: the listbox holds only options, and the keyboard opens the same menu with onmenu. -->
							{#if cardMenu}<div class="parasol-gallery-menu" class:lit aria-hidden="true">{@render cardMenu(c.item)}</div>{/if}
							{#if n}
								<!-- The note is read with the option (a listbox holds only options); this mark is its tooltip for the pointer. -->
								<span class="parasol-gallery-note" aria-hidden="true" {@attach shellTooltip(n)}><ParasolIcon name="lucide:info" class="size-3" /></span>
							{/if}
						</div>
					{/each}
				</div>
			</div>
		{:else}
			<div class="parasol-gallery-empty" role="presentation">{#if empty}{@render empty()}{:else}No {noun[1]} match{/if}</div>
		{/each}
	</div>
	{#if footer}<div class="parasol-gallery-footer">{@render footer()}</div>{/if}
</div>

<style>
	.parasol-gallery-picker {
		display: flex;
		flex-direction: column;
		min-height: 0;
		max-height: 100%;
		width: 20rem;
		max-width: 100%;
	}
	.parasol-gallery-search {
		flex: none;
		padding: var(--parasol-space-2) var(--parasol-space-2) var(--parasol-space-1);
	}
	.parasol-gallery-field {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		min-width: 0;
		height: 2rem;
		padding: 0 var(--parasol-space-2);
		/* A search field (design rule 8): a subtle line, darker on hover, the focus grey at 2px on focus. */
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-6);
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
		.parasol-gallery-text {
			display: flex;
			flex: 1;
			align-items: center;
			gap: var(--parasol-space-2);
			min-width: 0;
			height: 100%;
		}
		input {
			flex: 1;
			min-width: 0;
			background: transparent;
			outline: none;
			font-size: var(--parasol-type-body);
			text-overflow: ellipsis;
			/* iOS zooms into a field under 16px when it takes focus (rule 76). */
			@media (pointer: coarse) {
				font-size: max(1rem, var(--parasol-type-body));
			}
			&::placeholder {
				color: var(--muted-foreground);
			}
			&::-webkit-search-cancel-button {
				display: none;
			}
		}
	}
	.parasol-gallery-clear {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		margin-inline-end: calc(-1 * var(--parasol-space-1));
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		@media (hover: hover) {
			&:hover {
				color: var(--foreground);
				background: var(--parasol-tint-hover);
			}
		}
	}
	.parasol-gallery-list {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--parasol-space-3);
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: none;
		overflow-anchor: none;
		padding: var(--parasol-space-1) var(--parasol-space-2) var(--parasol-space-2);
	}
	.parasol-gallery-heading {
		padding: var(--parasol-space-1) var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	.parasol-gallery-grid {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		gap: var(--parasol-space-1);
	}
	.parasol-gallery-cell {
		position: relative;
		min-width: 0;
	}
	.parasol-gallery-card {
		display: block;
		width: 100%;
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		cursor: pointer;
		text-align: start;
		&.lit {
			background: var(--color-parasol-menu-highlight, var(--parasol-tint-hover));
		}
		/* Hover never overrides chosen (rule 6). */
		&.chosen {
			background: var(--parasol-tint-active);
		}
		&.ring {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
	}
	.parasol-gallery-preview {
		display: block;
		.locked & {
			opacity: 0.5;
		}
	}
	.parasol-gallery-footer {
		flex: none;
		padding: var(--parasol-space-2);
		border-top: 1px solid var(--border);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	/* A name that wraps keeps its icons on its first line: each icon is one line tall and centered in it. */
	.parasol-gallery-name {
		display: flex;
		align-items: flex-start;
		gap: var(--parasol-space-1);
		min-width: 0;
		margin-top: var(--parasol-space-1);
		padding: 0 var(--parasol-space-1);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		.chosen &,
		.lit & {
			color: var(--foreground);
		}
		& > :global(svg) {
			height: 1lh;
		}
	}
	/* A card's ⋯ menu: top right, shown while the card is pointed at, active, or its menu is open. */
	.parasol-gallery-menu {
		position: absolute;
		top: var(--parasol-space-2);
		right: var(--parasol-space-2);
		opacity: 0;
		transition: opacity var(--parasol-duration-fast) ease-out;
		.parasol-gallery-cell:hover > &,
		&.lit,
		&:focus-within,
		&:has([data-state='open']) {
			opacity: 1;
		}
		@media (hover: none) {
			opacity: 1;
		}
	}
	.parasol-gallery-note {
		position: absolute;
		right: var(--parasol-space-2);
		bottom: 0.375rem;
		display: inline-flex;
		color: var(--muted-foreground);
	}
	.parasol-gallery-empty {
		padding: var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
</style>
