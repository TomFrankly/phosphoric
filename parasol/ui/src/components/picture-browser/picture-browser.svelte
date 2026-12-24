<!--
  A scrolling two-column grid of pictures with their names under them, in groups under small
  headings: pick one of many looks, backgrounds or desks (the annotator's More looks, Paper
  background). The chosen tile has the active fill (rules 6, 56); hover is the hover fill and
  never replaces it. A fade shows at an edge while more tiles lie beyond it.

  The fades are overlays on the browser's own box, not stickies inside the scroller: a sticky
  edge sits inside the scroller's padding, so it left a strip of unfaded tiles above and below
  it. Here the scroller carries the padding and the fades sit flush with its top and bottom.
  Put it in a host with no padding of its own (a menu with `p-0`) so the scroller is the edge.

  Keys: arrows move across the grid (← → in reading order, ↑ ↓ to the tile nearest above or
  below, across groups), Home / End, Enter or Space picks. ← on the first column and Escape go
  to the host (a submenu closes). One Tab stop: the chosen tile. Inside a menu (`inMenu`) the
  tiles are menuitemradio; otherwise a listbox of options.

    <PictureBrowser
      label="Paper Background"
      groups={[{ label: 'Colours', items: [{ id: 'sage', name: 'Sage', background: '#b0c4a8' }] }]}
      selected={desk}
      onSelect={(id) => (desk = id)} />
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte'

	export type PictureItem = {
		id: string
		name: string
		/** An image URL, drawn to cover the picture. */
		image?: string
		/** A CSS background (a colour, a gradient); under an image, what shows while it loads. */
		background?: string
		/** Draws the picture itself (anything an image or a background can't say). */
		picture?: Snippet<[PictureItem]>
		disabled?: boolean
	}

	export type PictureGroup = {
		/** A small heading over the group; leave it out for a single, unnamed group. */
		label?: string
		items: PictureItem[]
	}
</script>

<script lang="ts">
	import { cn } from '../../utils.js'
	import { cssColor } from '../../css-value'
	import { clippedEnds } from '../../list-fade'
	import { pointerIntent } from '../../pointer-intent'

	let {
		groups,
		selected = null,
		onSelect,
		label,
		inMenu = false,
		autofocus = false,
		class: className,
		...rest
	}: {
		/** The pictures, in groups under small headings. */
		groups: PictureGroup[]
		/** The chosen item's id. */
		selected?: string | null
		/** Called with the picked item's id and the item. */
		onSelect: (id: string, item: PictureItem) => void
		/** The accessible name of the grid ("Paper Background"). */
		label: string
		/** In a menu: the tiles are menuitemradio rows and the grid a group, not a listbox. */
		inMenu?: boolean
		/** Focus the chosen tile (else the first) when it mounts. */
		autofocus?: boolean
		/** Classes added to the grid's outer box. */
		class?: string
		[key: `data-${string}`]: unknown
	} = $props()

	const uid = $props.id()
	let root = $state<HTMLElement | null>(null)
	let scroller = $state<HTMLElement | null>(null)
	let fade = $state({ top: false, bottom: false })
	/** The scrollbar's width, layout px: the fades stop short of it. */
	let gutter = $state(0)

	const all = $derived(groups.flatMap((g) => g.items))
	/** The tile that holds the Tab stop: the chosen one, else the first that can be picked. */
	const stop = $derived(
		all.find((i) => i.id === selected && !i.disabled)?.id ?? all.find((i) => !i.disabled)?.id,
	)

	const tiles = () => [
		...(scroller?.querySelectorAll<HTMLElement>('[data-picture-id]:not([aria-disabled="true"])') ?? []),
	]

	$effect(() => {
		const el = scroller
		if (!el) return
		const update = () => {
			const next = clippedEnds(el)
			if (next.top !== fade.top || next.bottom !== fade.bottom) fade = next
			gutter = Math.max(0, el.offsetWidth - el.clientWidth)
		}
		update()
		el.addEventListener('scroll', update, { passive: true })
		const ro = new ResizeObserver(update)
		ro.observe(el)
		if (el.firstElementChild) ro.observe(el.firstElementChild)
		return () => {
			el.removeEventListener('scroll', update)
			ro.disconnect()
		}
	})

	/**
	 * Scroll `tile` clear of the fades. Rects are screen px, scrollTop layout px (the popup can be
	 * scaled): convert with the scroller's own paint scale.
	 */
	function reveal(tile: HTMLElement) {
		const el = scroller
		if (!el) return
		const box = el.getBoundingClientRect()
		if (!box.height) return
		const toLayout = el.offsetHeight / box.height
		const r = tile.getBoundingClientRect()
		const fadeEl = root?.querySelector<HTMLElement>('[data-picture-browser-fade]')
		const room = Math.min(fadeEl?.offsetHeight ?? 0, el.clientHeight / 4)
		const top = el.scrollTop + (r.top - box.top) * toLayout
		const bottom = el.scrollTop + (r.bottom - box.top) * toLayout
		const index = tiles().indexOf(tile)
		if (index <= 1) el.scrollTop = 0
		else if (top - room < el.scrollTop) el.scrollTop = Math.max(0, top - room)
		else if (bottom + room > el.scrollTop + el.clientHeight)
			el.scrollTop = bottom + room - el.clientHeight
	}

	function move(tile: HTMLElement | null | undefined) {
		if (!tile) return
		tile.focus({ preventScroll: true })
		reveal(tile)
	}

	/** Focus the chosen tile (else the first), scrolled into view. */
	export function focus() {
		const list = tiles()
		move(list.find((el) => el.dataset.pictureId === selected) ?? list[0])
	}

	$effect(() => {
		if (!autofocus || !scroller) return
		const frame = requestAnimationFrame(() => focus())
		return () => cancelAnimationFrame(frame)
	})

	/** The tile nearest above or below `from` (screen px on both sides: only compared). */
	function nearest(from: HTMLElement, dir: 'up' | 'down'): HTMLElement | null {
		const here = from.getBoundingClientRect()
		const mid = here.left + here.width / 2
		let best: HTMLElement | null = null
		let bestScore = Infinity
		for (const el of tiles()) {
			if (el === from) continue
			const r = el.getBoundingClientRect()
			const dy = dir === 'down' ? r.top - here.bottom + 1 : here.top - r.bottom + 1
			if (dy < 0) continue
			const score = dy * 1000 + Math.abs(r.left + r.width / 2 - mid)
			if (score < bestScore) {
				bestScore = score
				best = el
			}
		}
		return best
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.altKey || event.ctrlKey || event.metaKey) return
		const list = tiles()
		const here = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-picture-id]') : null
		const at = here ? list.indexOf(here) : -1
		if (at < 0) return
		let next: HTMLElement | null | undefined
		switch (event.key) {
			case 'ArrowRight':
				next = list[at + 1]
				break
			case 'ArrowLeft':
				// The first column hands ← to the host (a submenu closes on it).
				if (here!.dataset.column === '0') return
				next = list[at - 1]
				break
			case 'ArrowDown':
				next = nearest(here!, 'down')
				break
			case 'ArrowUp':
				next = nearest(here!, 'up')
				break
			case 'Home':
				next = list[0]
				break
			case 'End':
				next = list[list.length - 1]
				break
			case 'PageDown':
			case 'PageUp': {
				const step = Math.max(2, Math.floor((scroller?.clientHeight ?? 0) / Math.max(1, here!.offsetHeight)) * 2)
				next = list[Math.max(0, Math.min(list.length - 1, at + (event.key === 'PageDown' ? step : -step)))]
				break
			}
			case 'Enter':
			case ' ':
				event.preventDefault()
				event.stopPropagation()
				here!.click()
				return
			default:
				return
		}
		event.preventDefault()
		event.stopPropagation()
		move(next)
	}

	function pick(item: PictureItem) {
		if (item.disabled) return
		onSelect(item.id, item)
	}
</script>

<div
	bind:this={root}
	class={cn('parasol-picture-browser', className)}
	data-picture-browser=""
	{...rest}>
	<div
		bind:this={scroller}
		class="parasol-picture-browser-scroll parasol-scroll-inset"
		role={inMenu ? 'group' : 'listbox'}
		aria-label={label}
		data-picture-browser-scroll=""
		{onkeydown}
		{@attach pointerIntent({
			rows: '[data-picture-id]',
			onhover: (row) => {
				// The pointer takes the cursor only while the keys are in the grid (rule 21).
				if (root?.contains(document.activeElement)) row.focus({ preventScroll: true })
			},
		})}>
		<div class="parasol-picture-browser-groups">
			{#each groups as group, g (g)}
				<div
					class="parasol-picture-browser-group"
					role="group"
					aria-labelledby={group.label ? `${uid}-group-${g}` : undefined}
					data-picture-group={group.label ?? ''}>
					{#if group.label}
						<div
							id="{uid}-group-{g}"
							class="parasol-picture-browser-heading">
							{group.label}
						</div>
					{/if}
					<div class="parasol-picture-browser-grid">
						{#each group.items as item, i (item.id)}
							{@const on = item.id === selected}
							<!-- choice-ok: a grid of picture tiles, not menu rows; the host menu closes on a pick or keeps a look's live preview. -->
							<button
								type="button"
								class="parasol-picture-browser-tile"
								role={inMenu ? 'menuitemradio' : 'option'}
								aria-selected={inMenu ? undefined : on}
								aria-checked={inMenu ? on : undefined}
								aria-disabled={item.disabled || undefined}
								data-selected={on || undefined}
								data-picture-id={item.id}
								data-column={i % 2}
								tabindex={item.id === stop ? 0 : -1}
								onclick={() => pick(item)}>
								<span
									class="parasol-picture-browser-pic"
									style:background={cssColor(item.background)}>
									{#if item.picture}
										{@render item.picture(item)}
									{:else if item.image}
										<img
											src={item.image}
											alt=""
											loading="lazy"
											draggable="false" />
									{/if}
								</span>
								<span class="parasol-picture-browser-name">{item.name}</span>
							</button>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	</div>
	<span
		aria-hidden="true"
		class="parasol-picture-browser-fade"
		data-picture-browser-fade="top"
		data-shown={fade.top || undefined}
		style:right="{gutter}px"></span>
	<span
		aria-hidden="true"
		class="parasol-picture-browser-fade"
		data-picture-browser-fade="bottom"
		data-shown={fade.bottom || undefined}
		style:right="{gutter}px"></span>
</div>

<style>
	.parasol-picture-browser {
		/* A host can set, on itself: --parasol-picture-browser-bg (the surface behind it, which the
		   fades fade to; a menu's by default), --parasol-picture-browser-col (a column's width) and
		   --parasol-picture-browser-fade (the fades' height). */
		--pb-bg: var(--parasol-picture-browser-bg, var(--color-parasol-menu-bg, var(--popover)));
		--pb-col: var(--parasol-picture-browser-col, calc(var(--parasol-space-12) + var(--parasol-space-12)));
		--pb-fade: var(--parasol-picture-browser-fade, var(--parasol-space-5));
		position: relative;
		/* A menu row's value column is end-aligned; headings start at the left wherever it sits. */
		text-align: start;
		display: flex;
		flex-direction: column;
		min-height: 0;
		max-height: 100%;
	}
	.parasol-picture-browser-scroll {
		flex: 1 1 auto;
		min-height: 0;
		overflow-x: hidden;
		overflow-y: auto;
		overscroll-behavior: none;
		padding: var(--parasol-menu-padding, var(--parasol-space-1)) var(--parasol-menu-item-inset, var(--parasol-space-1));
	}
	.parasol-picture-browser-groups {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.parasol-picture-browser-heading {
		padding: var(--parasol-space-1) var(--parasol-space-1-5) var(--parasol-space-0-5);
		font-size: var(--parasol-type-caption);
		font-weight: var(--font-weight-medium);
		color: var(--subtle-foreground);
		user-select: none;
	}
	.parasol-picture-browser-grid {
		display: grid;
		grid-template-columns: repeat(2, var(--pb-col));
		gap: var(--parasol-space-0-5);
	}
	.parasol-picture-browser-tile {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--parasol-space-1);
		min-width: 0;
		padding: var(--parasol-space-1-5) var(--parasol-space-1-5) var(--parasol-space-1);
		border-radius: var(--parasol-menu-item-radius, var(--parasol-radius-6));
		background: transparent;
		color: var(--foreground);
		text-align: center;
		cursor: pointer;
		/* One highlight for the pointer and the keys; never over the chosen tile (rules 6, 21). */
		&:hover:not([data-selected]):not(:global([data-pointer-idle]) *),
		&:focus-visible:not([data-selected]) {
			background: var(--color-parasol-menu-highlight, var(--parasol-tint-hover));
		}
		&[data-selected] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
		&[aria-disabled='true'] {
			color: var(--disabled-foreground);
			cursor: default;
		}
	}
	.parasol-picture-browser-pic {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 16 / 10;
		flex: none;
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--foreground) 8%, transparent);
		& > img {
			display: block;
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
	}
	.parasol-picture-browser-name {
		display: -webkit-box;
		min-width: 0;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow-wrap: anywhere;
		font-size: var(--parasol-type-caption);
		font-weight: var(--font-weight-medium);
		color: var(--foreground-strong);
	}
	.parasol-picture-browser-tile[aria-disabled='true'] .parasol-picture-browser-name {
		color: inherit;
	}
	/* Flush with the scroller's top and bottom edges: overlays on the browser's box. */
	.parasol-picture-browser-fade {
		position: absolute;
		left: 0;
		z-index: 1;
		height: var(--pb-fade);
		pointer-events: none;
		opacity: 0;
		transition: opacity var(--parasol-duration-base) var(--parasol-ease-out);
		&[data-shown] {
			opacity: 1;
		}
		&[data-picture-browser-fade='top'] {
			top: 0;
			background: linear-gradient(to bottom, var(--pb-bg), transparent);
		}
		&[data-picture-browser-fade='bottom'] {
			bottom: 0;
			background: linear-gradient(to top, var(--pb-bg), transparent);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-picture-browser-fade {
			transition: none;
		}
	}
</style>
