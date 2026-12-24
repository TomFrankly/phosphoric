<!--
  @component
  The format bar's link field. Alone it is a text field for an address: Enter sets the link as
  typed, Escape closes it. With `search` (PageEditor's `linkSearch`) it is also the search box for
  the app's own things, as WordPress's and Notion's link fields are: a combobox over a list under
  the bar. It opens with its address selected, so typing or a paste replaces it at once.

  - Typing asks `search` after a short pause (`delay`); a paste asks at once. A newer query aborts
    the one before it, and the last answer stays until the next one comes. "Searching…" shows only
    once a wait has lasted (flourish 29); "No results" once there is an answer with nothing in it.
  - When the text reads as an address (extensions/link/search.ts `looksLikeAddress`), the first
    row is "Link to <the text>": Enter on it sets the link as typed. A pasted address of one of the
    app's things comes back from the app as a suggestion, so it is the next row down.
  - ↑ ↓ PageUp PageDown move the highlight (the caret stays in the field), Enter picks, a press on a
    row picks it, Escape closes the field.
  - An existing link opened for editing shows, under the field, the title of the thing it points
    at when the app recognises its address (`match`, or a suggestion with exactly that address).
  - `above` puts the list over the bar (a touch screen's bar sits on the keyboard).
-->
<script lang="ts">
	import { tick, untrack } from 'svelte'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { comboboxProps, listboxProps, listKeyMove, moveIndex, optionId, optionProps } from '@parasolui/ui/a11y'
	import { useDelayedBusy } from '@parasolui/ui/delayed-busy'
	import { revealRow } from '@parasolui/ui/list'
	import { pointerIntent } from '@parasolui/ui/pointer'
	import { menuActionTextClass, menuItemClass, menuLabelClass, menuShortcutClass, menuSurfaceClass } from '@parasolui/ui/overlay'
	import { addressIcon, groupSuggestions, looksLikeAddress, matchFor, type LinkSearch, type LinkSuggestion } from '../extensions/link'
	import { windowArea } from './floating'

	let {
		value = $bindable(),
		search,
		delay = 150,
		above = false,
		onapply,
		oncancel,
		onblur,
	}: {
		/** The address being typed. */
		value: string
		/** The app's search: the field becomes a combobox over its suggestions. */
		search?: LinkSearch
		/** ms of quiet typing before `search` is asked. */
		delay?: number
		/** The list opens over the field rather than under it. */
		above?: boolean
		/** Set the link to this address (as typed, or a suggestion's). */
		onapply: (href: string) => void
		/** Escape: close the field, the link as it was. */
		oncancel: () => void
		onblur?: () => void
	} = $props()

	/** The link's address when the field opened ('' for a new link). */
	const initial = untrack(() => value)
	const uid = $props.id()
	const listId = `${uid}-links`

	let items = $state<LinkSuggestion[]>([])
	/** The query the last answer was for, or null before any. */
	let answered = $state<string | null>(null)
	let pending = $state(false)
	/** What the link being edited points at, when the app knows its address. */
	let existing = $state<LinkSuggestion | null>(null)
	let active = $state(0)
	let list = $state<HTMLElement | null>(null)
	let panel = $state<HTMLElement | null>(null)
	let shift = $state(0)
	const busy = useDelayedBusy(() => pending)

	let controller: AbortController | null = null
	let timer: ReturnType<typeof setTimeout> | undefined
	let pasted = false

	function ask(query: string) {
		clearTimeout(timer)
		controller?.abort()
		const q = query.trim()
		if (!search || !q) {
			controller = null
			pending = false
			items = []
			answered = null
			return
		}
		const mine = new AbortController()
		controller = mine
		pending = true
		search(q, mine.signal).then(
			(found) => {
				if (mine.signal.aborted) return
				items = found
				answered = q
				pending = false
				if (q === initial.trim()) existing = matchFor(q, found)
			},
			() => {
				if (mine.signal.aborted) return
				items = []
				answered = q
				pending = false
			},
		)
	}

	// The link being edited: ask about its address at once, to name what it points at.
	$effect(() => {
		if (search && initial.trim()) untrack(() => ask(initial))
		return () => (clearTimeout(timer), controller?.abort())
	})

	function typed() {
		clearTimeout(timer)
		if (pasted) {
			pasted = false
			ask(value)
		} else timer = setTimeout(() => ask(value), delay)
	}

	const edited = $derived(value !== initial)
	const text = $derived(value.trim())
	const address = $derived(!!search && looksLikeAddress(text))
	/** The suggestions shown: the last answer, while the text is still being searched. */
	const shown = $derived(text && edited ? items : [])
	const groups = $derived(groupSuggestions(shown, address ? 1 : 0))
	const count = $derived((address ? 1 : 0) + shown.length)
	const empty = $derived(!!text && edited && !address && !pending && answered !== null && !items.length)
	const open = $derived(!!search && !!text && edited && (count > 0 || busy.current || empty))
	const naming = $derived(!edited && existing)

	// A new answer, or the Link to row coming or going: the highlight goes back to the first row.
	$effect(() => {
		void shown
		void address
		active = 0
	})
	$effect(() => {
		void active
		if (open) tick().then(() => revealRow(list, list?.querySelector('[data-highlighted]')))
	})
	// The list is wider than the field: on a narrow window (or shell) it moves left to stay in it.
	$effect(() => {
		if (!panel) return
		void count
		shift = 0
		tick().then(() => {
			if (!panel) return
			const r = panel.getBoundingClientRect()
			const area = windowArea(panel)
			let by = Math.min(0, area.right - 8 - r.right)
			if (r.left + by < area.left + 8) by = area.left + 8 - r.left
			shift = by
		})
	})

	function pick(index: number) {
		if (address && index === 0) return onapply(value)
		const item = groups.flatMap((g) => g.rows).find((r) => r.index === index)?.item
		onapply(item ? item.href : value)
	}

	function keydown(e: KeyboardEvent) {
		// An Enter that confirms an IME's pick (keyCode 229) isn't the field's.
		if (e.isComposing || e.keyCode === 229) return
		if (e.key === 'Escape') {
			e.preventDefault()
			oncancel()
			return
		}
		if (e.key === 'Enter') {
			e.preventDefault()
			if (open && count) pick(active)
			else onapply(value)
			return
		}
		const move = open && count ? listKeyMove(e) : null
		if (move === null) return
		e.preventDefault()
		active = moveIndex(active, move, count)
	}
</script>

<!-- The bar around the field takes the ring colour (focus-within:border-ring); the field itself draws none. -->
<!-- field-ok: a bare field inside the link bar, which is the box; it is the bar's control height (rule 101). -->
<input
	data-focus-park
	class="pm-link-input h-6 w-52 min-w-0 bg-transparent px-1.5 text-label placeholder:text-subtle-foreground"
	placeholder={search ? 'Search or paste a link' : 'Paste or type a link'}
	aria-label="Link address"
	{...search ? comboboxProps({ listId, activeIndex: open && count ? active : -1, expanded: open, label: 'Link address' }) : {}}
	aria-describedby={naming ? `${uid}-now` : undefined}
	bind:value
	{@attach (field) => (field.focus(), field.select())}
	oninput={search ? typed : undefined}
	onpaste={search ? () => (pasted = true) : undefined}
	onkeydown={keydown}
	{onblur}
	data-testid="link-field"
/>
{#if search && (open || naming)}
	<div
		bind:this={panel}
		class="pm-link-list absolute left-0 flex w-80 max-w-[calc(100vw-1rem)] flex-col {menuSurfaceClass} {above ? 'bottom-full mb-1' : 'top-full mt-1'}"
		style:translate={shift ? `${shift}px 0` : undefined}
		data-slot="link-search"
		data-parasol-menu=""
		data-testid="link-search"
	>
		{#if naming && existing}
			<p id="{uid}-now" class="flex min-w-0 items-center gap-2 px-(--parasol-menu-item-px) py-(--parasol-menu-item-py) text-label text-muted-foreground" data-testid="link-now">
				<ParasolIcon name={existing.icon ?? 'lucide:file-text'} />
				<span class="min-w-0 flex-1 truncate text-foreground">{existing.title}</span>
				{#if existing.kind}<span class={menuShortcutClass}>{existing.kind}</span>{/if}
			</p>
		{:else}
			<div
				bind:this={list}
				class="flex max-h-72 flex-col overflow-y-auto overscroll-contain"
				{...listboxProps({ id: listId, label: 'Links' })}
				tabindex="-1"
				{@attach pointerIntent({ onhover: (row) => (active = Number(row.dataset.index)), resetOn: shown })}
			>
				{#if address}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div class="{menuItemClass} {menuActionTextClass}" {...optionProps(listId, 0, { selected: active === 0 })} data-highlighted={active === 0 ? '' : undefined} data-index="0" tabindex="-1" onmousedown={(e) => e.preventDefault()} onclick={() => pick(0)} data-testid="link-to">
						<ParasolIcon name={addressIcon(text)} />
						<span class="min-w-0 flex-1 truncate">Link to {text}</span>
					</div>
				{/if}
				{#each groups as group, g (group.name ?? g)}
					{#if group.name}
						<div role="group" aria-labelledby="{uid}-g{g}">
							<p class={menuLabelClass} id="{uid}-g{g}">{group.name}</p>
							{#each group.rows as { item, index } (index)}{@render row(item, index)}{/each}
						</div>
					{:else}
						{#each group.rows as { item, index } (index)}{@render row(item, index)}{/each}
					{/if}
				{/each}
			</div>
			{#if busy.current}
				<p class="flex items-center gap-2 px-(--parasol-menu-item-px) py-(--parasol-menu-item-py) text-label text-subtle-foreground" role="status" data-testid="link-searching"><ParasolIcon name="lucide:loader-circle" class="animate-spin" />Searching…</p>
			{:else if empty}
				<p class="px-(--parasol-menu-item-px) py-(--parasol-menu-item-py) text-label text-subtle-foreground" role="status" data-testid="link-empty">No results</p>
			{/if}
		{/if}
	</div>
{/if}

{#snippet row(item: LinkSuggestion, index: number)}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div
		class="{menuItemClass} {menuActionTextClass}"
		{...optionProps(listId, index, { selected: active === index })}
		data-highlighted={active === index ? '' : undefined}
		data-index={index}
		tabindex="-1"
		onmousedown={(e) => e.preventDefault()}
		onclick={() => pick(index)}
		data-testid="link-suggestion"
	>
		<ParasolIcon name={item.icon ?? 'lucide:file-text'} />
		<span class="flex min-w-0 flex-1 flex-col">
			<span class="truncate">{item.title}</span>
			{#if item.subtitle}<span class="truncate text-caption text-subtle-foreground">{item.subtitle}</span>{/if}
		</span>
		{#if item.kind}<span class={menuShortcutClass}>{item.kind}</span>{/if}
	</div>
{/snippet}

<style>
	.pm-link-list {
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
