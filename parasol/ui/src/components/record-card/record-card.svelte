<!--
  A record as a card: a cover picture on top (optional), its title, and a few lines of its values
  underneath. Use it for the items of a gallery or a board column, where each card is one thing
  you can select, open and drag. It is only the card's look and its states: the border, the cover
  box, the body's padding, and the selected / current / dimmed marks. What a press, a double-click
  or a drag does is the owner's, so `role`, `tabindex`, `data-*` and the pointer handlers go
  straight onto the card (rest props).

  A small pick-one option in a grid is Tile; a panel of settings or a summary is Card
  (@parasolui/ui/card); a row in a list is ListRow.

    <RecordCard title="Quarterly report" image={cover} selected={picked} role="gridcell" onpointerdown={pick}>
      <TagList items={labels} />
    </RecordCard>

  `image` draws the cover: a URL, or null for an empty cover box (a plain fill, no "no picture"
  icon), so cards with and without a picture line up. Leave it out for no cover. A picture that doesn't load (offline, or gone) shows Media's placeholder, the
  image-off icon, until `image` changes. A copy from `imageSrcset` that doesn't load falls back to
  `image` first. For anything else on top (a Media, a
  map, a video player), pass a `cover` snippet. It gets the card's own picture as a snippet, so it can
  draw that for some records and something else for others (a player for a video file):

    {#snippet cover(picture)}{#if video}<video src={video} controls></video>{:else}{@render picture()}{/if}{/snippet}

  The picture loads lazily (`loading`) and, given its `imageWidth` and `imageHeight`, holds its
  shape before it arrives, so a card that keeps its own height doesn't jump. Given a `placeholder`
  (the picture's main color), the cover box is that color while it draws the picture and the picture
  isn't decoded yet, so a card scrolled into view is never an empty box. Once it's decoded, a
  contained picture's bands are the cover's usual fill. A title that is more than text (an InlineEdit) is a
  `title` snippet.

  The cover box is 16:10 by default, so cards in a grid line up. `coverHeight="auto"` lets it take
  its content's height (a picture its own shape: a masonry gallery), a number sets its height in px.
  Leave out `title` and `children` for a card that is only its cover (a gallery of pictures).
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import type { ClassValue, HTMLAttributes } from 'svelte/elements'
	import { frameStyle, type Picture } from '../../picture/picture'
	import ParasolIcon from '../../icon.svelte'

	let {
		title,
		image,
		imageWidth,
		imageHeight,
		imageSrcset,
		imageSizes,
		placeholder,
		loading = 'lazy',
		fit = 'cover',
		frame,
		cover,
		coverHeight,
		selected = false,
		current = false,
		dimmed = false,
		class: className,
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'class' | 'children'> & {
		/** Any `data-*` attribute lands on the card. */
		[key: `data-${string}`]: unknown
		/** The record's name: plain text (one line, cut with an ellipsis), or a snippet that draws it. Left out (with no `children`), the card is its cover alone. */
		title?: string | Snippet
		/** The cover picture's URL. `null` or `''` keeps the cover box and shows a "no picture" icon; leave it out for no cover. */
		image?: string | null
		/** The picture's own width and height (px, or any two numbers in its proportions): set on the image, so it holds its shape before it loads. */
		imageWidth?: number
		/** The picture's own height, with `imageWidth`: it holds the image's shape before it loads. */
		imageHeight?: number
		/** The picture at other widths, an `srcset` attribute (`a.webp 400w, b.webp 1000w`; @parasolui/ui/picture's `srcsetOf`), so a 2× or 3× screen takes a sharper copy. */
		imageSrcset?: string
		/** How wide the picture is drawn, a `sizes` attribute (`coverSizes`), for the browser to pick from `imageSrcset`. Left out with a srcset: the drawn width where the browser can work it out (`auto`, lazy pictures only), else 300px. */
		imageSizes?: string
		/** A CSS color (the picture's main color) that fills the cover box until the picture is decoded. */
		placeholder?: string
		/** When the picture loads: once it's near the screen (`lazy`, the default) or straight away (`eager`). */
		loading?: 'lazy' | 'eager'
		/** How the picture fills the cover box: cropped to fill it (`cover`) or shown whole (`contain`). */
		fit?: 'cover' | 'contain'
		/** Where a cropped picture centers (its focal point) and how far it's zoomed (@parasolui/ui/picture), as the page's cover frames it. Only with `fit="cover"`. */
		frame?: Pick<Picture, 'focus' | 'zoom'> | null
		/** Draws the cover box's content in place of `image`. It gets the card's picture (`image`) as a snippet, to draw it where it likes. */
		cover?: Snippet<[picture: Snippet]>
		/** The cover box's height: 16:10 when left out, its content's own height (`'auto'`), or this many px. */
		coverHeight?: number | 'auto'
		/** The card is drawn as part of the selection: the primary ring and the selected tint. Sets `aria-selected` when the card has a `role`, unless the owner passes its own `aria-selected` (a card drawn as the one the keys are on without being selected: the open card). */
		selected?: boolean
		/** The card is the one that is open (in a side pane, say): a primary border and the calm open tint (`--parasol-opened-mix`, as an open row's); a selected card takes the stronger selected tint. */
		current?: boolean
		/** The card is there but set aside (a hidden or archived record): drawn faded. */
		dimmed?: boolean
		/** Classes added to the card's root element. */
		class?: ClassValue
		/** The body under the title: the record's values, a line each. */
		children?: Snippet
	} = $props()

	// The picture that didn't load (offline, gone): Media's placeholder, the image-off icon, in its place.
	let failed = $state<string | null>(null)
	// A srcset whose copy didn't load: the card drops it and shows `image` alone before giving up.
	let dropped = $state<string | null>(null)
	const srcset = $derived(imageSrcset && dropped !== imageSrcset ? imageSrcset : undefined)
	const miss = () => {
		if (srcset) dropped = srcset
		else failed = image ?? null
	}
	// The picture whose <img> is on the card, and whether it's decoded: the placeholder fills only in between.
	let drawn = $state<{ src: string; decoded: boolean } | null>(null)
	const filled = $derived(placeholder && drawn && drawn.src === image && !drawn.decoded ? placeholder : undefined)
	const paint = (src: string) => (img: HTMLImageElement) => {
		let live = true
		drawn = { src, decoded: false }
		const done = () => {
			if (live) drawn = { src, decoded: true }
		}
		const decode = () => img.decode().then(done, done)
		if (img.complete && img.naturalWidth) decode()
		else img.addEventListener('load', decode, { once: true })
		return () => {
			live = false
			img.removeEventListener('load', decode)
			if (drawn?.src === src) drawn = null
		}
	}

	// aria-selected only means something on a role that can be selected (gridcell, option, row).
	// An owner's own aria-selected wins: the views draw the open card as selected while it isn't.
	const aria = $derived(rest.role ? { 'aria-selected': rest['aria-selected'] ?? selected } : {})
</script>

{#snippet picture()}{#if image && failed === image}<span class="parasol-record-card-failed" data-testid="record-card-failed"><ParasolIcon name="lucide:image-off" /></span>{:else if image}<img src={image} {srcset} sizes={srcset ? (imageSizes ?? (loading === 'lazy' ? 'auto, 300px' : '300px')) : undefined} alt="" draggable="false" {loading} decoding="async" width={imageWidth} height={imageHeight} style={fit === 'cover' ? frameStyle(frame) : 'object-fit: contain;'} {@attach paint(image)} onerror={miss} />{/if}{/snippet}

<div {...rest} {...aria} class={['parasol-record-card', className]} data-selected={selected || undefined} data-current={current || undefined} data-dimmed={dimmed || undefined}>
	{#if cover || image !== undefined}
		<div class="parasol-record-card-cover" data-height={coverHeight === undefined ? undefined : coverHeight === 'auto' ? 'auto' : 'set'} style:height={typeof coverHeight === 'number' ? `${coverHeight}px` : undefined} style:background-color={filled} data-placeholder={filled ? '' : undefined}>
			{#if cover}
				{@render cover(picture)}
			{:else}
				{@render picture()}
			{/if}
		</div>
	{/if}
	{#if title || children}
		<div class="parasol-record-card-body">
			{#if title}
				<div class="parasol-record-card-title" data-text={typeof title === 'string' ? '' : undefined}>
					{#if typeof title === 'string'}{title}{:else}{@render title()}{/if}
				</div>
			{/if}
			{@render children?.()}
		</div>
	{/if}
</div>

<style>
	.parasol-record-card {
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-8);
		background: var(--card, var(--background));
		overflow: hidden;
		user-select: none;
		cursor: default;
	}
	@media (hover: hover) {
		.parasol-record-card:hover {
			border-color: color-mix(in oklab, var(--foreground) 22%, var(--border));
		}
	}
	/* Open: the primary border and the open row's calm tint (@parasolui/views' --parasol-opened-mix), so an open
	   card reads like an open row in a list, however it was opened. */
	.parasol-record-card[data-current] {
		border-color: color-mix(in oklab, var(--primary) 70%, var(--border));
		background: color-mix(in oklab, var(--primary) var(--parasol-opened-mix, 5%), var(--card, var(--background)));
	}
	/* Selected: a tint and the primary ring, so it can't be mistaken for the open card (a border only).
	   The ring's second pixel is inside the card, over its cover: a shadow outside it was cut off
	   wherever a list scrolled the card flush against its edge, so one side drew thinner. */
	.parasol-record-card[data-selected] {
		border-color: var(--primary);
		background: color-mix(in oklab, var(--parasol-selected-hue, var(--primary)) var(--parasol-selected-mix, 9%), var(--card, var(--background)));
	}
	.parasol-record-card[data-selected]::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: calc(var(--parasol-radius-8) - 1px);
		box-shadow: inset 0 0 0 1px var(--primary);
		pointer-events: none;
	}
	/* focus-ok: a field typed in a selected card (its title, renamed in place) shows no ring of its
	   own; the card's ring already marks where the focus is, and a second one nested in it read as two. */
	.parasol-record-card[data-selected] :global(.parasol-field-focus:is(:focus, :focus-visible)) {
		outline: none;
		box-shadow: none;
	}
	.parasol-record-card[data-dimmed] {
		opacity: 0.55;
	}
	.parasol-record-card-cover {
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 10;
		background: var(--muted);
		border-bottom: 1px solid var(--border-subtle);
		overflow: hidden;
	}
	/* One cell the cover's own size, so a picture's 100% height is the cover's (a bare auto track
	   takes the picture's own height, and a square one overflows: Contain then crops). */
	.parasol-record-card-cover:not([data-height='auto']) {
		grid-template: 100% / 100%;
	}
	.parasol-record-card-failed {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		min-height: 3rem;
		color: var(--disabled-foreground);
		container-type: inline-size;
	}
	/* Media's failed icon, at its size. */
	.parasol-record-card-failed :global(svg) {
		width: clamp(0.875rem, 28cqi, 3rem);
		height: clamp(0.875rem, 28cqi, 3rem);
	}
	.parasol-record-card-cover img {
		width: 100%;
		height: 100%;
		display: block;
	}
	/* Its content's height (a picture its own shape), or a set one: no ratio. */
	.parasol-record-card-cover[data-height] {
		aspect-ratio: auto;
	}
	.parasol-record-card-cover[data-height='auto'] {
		display: block;
	}
	.parasol-record-card-cover[data-height='auto'] img {
		height: auto;
	}
	/* A cover drawn by the owner that came out empty (no picture, no player) takes no room. */
	.parasol-record-card-cover[data-height='auto']:empty {
		display: none;
	}
	/* A card that is only its cover: no line under it. */
	.parasol-record-card-cover:last-child {
		border-bottom: 0;
	}
	.parasol-record-card-body {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-2-5) var(--parasol-space-3) var(--parasol-space-3);
		min-width: 0;
	}
	.parasol-record-card-title {
		min-width: 0;
		font-weight: 600;
	}
	.parasol-record-card-title[data-text] {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
