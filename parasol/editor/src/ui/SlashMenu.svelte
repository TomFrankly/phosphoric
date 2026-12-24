<!--
  @component
  The `/` menu (blocks: every extension's `slashItems`, then `setHostSlashItems`') and the `@` menu
  (mentions, grouped), at the caret. The caret stays in the text: PageEditor moves `index` with the
  keys, and a row's press picks it.

  `docked` (a touch screen): the list sits across the bottom of the visible area, on top of the
  keyboard toolbar (`above`, its height) or the keyboard, with 44px rows, as Notion's app has it.
  At the caret it would land under the keyboard or the finger.
-->
<script lang="ts">
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { pointerIntent } from '@parasolui/ui/pointer'
	import { menuActionTextClass, menuItemClass, menuLabelClass, menuShortcutClass, menuSurfaceClass } from '@parasolui/ui/overlay'
	import type { SlashItem } from '../core/extension'
	import type { MentionHit } from '../core/services'
	import type { SlashState } from '../extensions/menus'
	import { clamp, fixedAt, floating, windowArea } from './floating'
	import { visibleArea } from './touch-dock.svelte'

	let {
		slash,
		matches,
		hits,
		index = $bindable(),
		list = $bindable(),
		near,
		docked = false,
		above = 0,
		taken = $bindable(0),
		onpick,
		onmention,
	}: {
		slash: SlashState | null
		/** The `/` menu's rows for the query. */
		matches: SlashItem[]
		/** The `@` menu's rows for the query. */
		hits: MentionHit[]
		/** The highlighted row. */
		index: number
		/** The open list's element (PageEditor scrolls the highlighted row into view). */
		list: HTMLElement | null
		near: HTMLElement
		/** Across the bottom of the visible area, over the keyboard (a touch screen). */
		docked?: boolean
		/** With `docked`, how much room the keyboard toolbar takes at the bottom. */
		above?: number
		/** With `docked`, the room the open list takes above that, gap included (0 while it's closed): PageEditor keeps the line being typed above it. */
		taken?: number
		onpick: (item: SlashItem) => void
		onmention: (hit: MentionHit) => void
	} = $props()

	let menuHeight = $state(0)
	// The caret stays in the page, so the page is the menu's combobox: it points at the open list and
	// its highlighted row (aria-activedescendant), and a screen reader reads that row as the keys
	// move. The ids are this menu's own, so two editors on a page don't share them.
	const uid = $props.id()
	const optionId = (i: number) => `${uid}-${i}`
	const openList = $derived(slash && hits.length ? 'mention' : slash && matches.length ? 'blocks' : null)
	$effect(() => {
		const el = near
		if (!openList) return
		const count = openList === 'mention' ? hits.length : matches.length
		el.setAttribute('aria-controls', `${uid}-list`)
		el.setAttribute('aria-autocomplete', 'list')
		el.setAttribute('aria-activedescendant', optionId(Math.min(index, count - 1)))
		return () => ['aria-controls', 'aria-autocomplete', 'aria-activedescendant'].forEach((a) => el.removeAttribute(a))
	})
	/** The `@` menu's rows in their groups, each row with its index in `hits`. */
	const groups = $derived.by(() => {
		const out: { name: string; rows: { hit: MentionHit; i: number }[] }[] = []
		hits.forEach((hit, i) => {
			if (hit.group !== out[out.length - 1]?.name) out.push({ name: hit.group, rows: [] })
			out[out.length - 1].rows.push({ hit, i })
		})
		return out
	})
	// Read on a touch screen only: the visible area isn't needed (or read) with a mouse.
	const visible = visibleArea(() => docked)
	const GAP = 8
	/** With `docked`: the list's top in window pixels, and the most it may be tall. */
	const dock = $derived.by(() => {
		if (!docked) return null
		const a = visible.current
		const room = Math.max(120, Math.round((a.height - above) * 0.45))
		return { a, room, top: a.top + a.height - above - GAP - Math.min(menuHeight, room) }
	})
	$effect(() => {
		taken = openList && dock && menuHeight ? Math.min(menuHeight, dock.room) + GAP : 0
	})
	const style = $derived.by(() => {
		if (!slash) return ''
		if (dock) return `${fixedAt(near, dock.a.left + GAP, dock.top)};width:${Math.round(dock.a.width - 2 * GAP)}px;max-height:${dock.room}px`
		// Below the caret, above it when there's no room; inside the window and the shell around it.
		const area = windowArea(near)
		const below = slash.box.bottom + 6
		const top = below + menuHeight > area.bottom - 8 ? Math.max(area.top + 8, slash.box.top - menuHeight - 6) : below
		return fixedAt(near, clamp(slash.box.left, area.left + 8, area.right - (slash.kind === 'mention' ? 296 : 232)), top)
	})
</script>

{#if slash && hits.length}
	<div
		use:floating={near}
		class="pm-float fixed flex max-h-80 w-72 flex-col overflow-y-auto {menuSurfaceClass}"
		data-slot="mention-menu"
		data-parasol-menu=""
		{style}
		bind:offsetHeight={menuHeight}
		role="listbox"
		id="{uid}-list"
		aria-label="Mention"
		tabindex="-1"
		onmousedown={(e) => e.preventDefault()}
		data-testid="mention-menu"
		bind:this={list}
		{@attach pointerIntent({ onhover: (row) => (index = Number(row.dataset.index)), resetOn: hits })}
	>
		{#each groups as group, g (g)}
			<div role="group" aria-labelledby="{uid}-g{g}">
				<p class={menuLabelClass} id="{uid}-g{g}">{group.name}</p>
				{#each group.rows as { hit, i } (hit.id)}
					<!-- The kit's menu row (menu.variants.ts): the caret stays in the text, so the keys move
					     `data-highlighted` here rather than focus. -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						class="{menuItemClass} {menuActionTextClass} {docked ? 'min-h-11' : ''}"
						role="option"
						id={optionId(i)}
						tabindex="-1"
						aria-selected={i === index}
						data-highlighted={i === index ? '' : undefined}
						data-index={i}
						onclick={() => onmention(hit)}
						data-testid="mention-{hit.id}"
					>
						<ParasolIcon name={hit.icon ?? 'lucide:at-sign'} />
						<span class="min-w-0 flex-1 truncate">{hit.label}</span>
						{#if hit.hint}<span class={menuShortcutClass}>{hit.hint}</span>{/if}
					</div>
				{/each}
			</div>
		{/each}
	</div>
{/if}

{#if slash && matches.length}
	<div
		use:floating={near}
		class="pm-float fixed flex max-h-64 w-56 flex-col overflow-y-auto {menuSurfaceClass}"
		data-slot="slash-menu"
		data-parasol-menu=""
		{style}
		bind:offsetHeight={menuHeight}
		role="listbox"
		id="{uid}-list"
		aria-label="Blocks"
		tabindex="-1"
		onmousedown={(e) => e.preventDefault()}
		data-testid="slash-menu"
		bind:this={list}
		{@attach pointerIntent({ onhover: (row) => (index = Number(row.dataset.index)), resetOn: matches })}
	>
		{#each matches as item, i (item.id)}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<div
				class="{menuItemClass} {menuActionTextClass} {docked ? 'min-h-11' : ''}"
				role="option"
				id={optionId(i)}
				tabindex="-1"
				aria-selected={i === index}
				data-highlighted={i === index ? '' : undefined}
				data-index={i}
				onclick={() => onpick(item)}
				data-testid="slash-{item.id}"
			>
				<span class="flex-1">{item.label}</span>
				{#if item.hint}<span class="{menuShortcutClass} font-mono">{item.hint}</span>{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	/* The / and @ lists wear the kit's menu surface: its bg and hairline edge (border-parasol-menu-border;
	   a bare `border` is drawn in the text colour) and the popover shadow. */
	.pm-float {
		z-index: 60;
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
