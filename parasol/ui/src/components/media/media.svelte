<!--
  An image in a frame. The frame holds its size before the image arrives (no layout jump), pulses
  softly while it loads, fades the image in, and shows an icon if it fails. Images already in the
  cache don't flash. The backdrop is the muted fill or a hue's tint. One part for a list
  thumbnail, an avatar (`radius="full"`) and a detail hero.

    <Media src={avatar} alt="" size="2.5rem" radius="full" />               (a list row's avatar)
    <Media src={cover} alt="Quarterly report" hue="blue" ratio="16 / 9" eager />   (a detail hero)

  `alt=""` when the name is already beside it (a row), the thing's name when it stands alone.
  Without `size` it fills its container's width at `ratio`; `maxSize` fills it up to a limit
  (`maxSize="15rem"`: square, at most 15rem, full width on a phone). A hero in a wide pane takes
  `maxHeight="17rem"` instead: it fills the pane's width, keeps its ratio, and a tall window never
  makes it taller than that; the artwork sits centred in the frame.

  Contained artwork (a sprite, a logo, a product shot) never touches the frame's edge: the image
  is inset by `--parasol-media-inset` (8% of the frame). Pass `bleed` for a full-bleed photo that
  should fill the frame. A negative `inset` crops an image with padding of its own (a small icon
  or pixel art); `pixelated` scales pixel art without smoothing. The image has `max-width: none`, so Tailwind's preflight can't pin a scaled image to
  the frame's start edge.

  `lightbox` is for a picture that is the thing itself (a page's header image, an image property):
  a double-click opens it large (`@parasolui/ui/lightbox`, rule 96). Never on a card's or a row's
  thumbnail, where a double-click opens the row.
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import type { IconName } from '../../icons'
	import type { Hue } from '@parasolui/tokens/hues'
	import { hueVar } from '../../css-value'
	import { lightbox as opensLarge } from '../../lightbox/attach'

	let {
		src,
		alt,
		ratio = '1',
		size,
		fit = 'contain',
		inset,
		bleed = false,
		maxSize,
		maxHeight,
		radius = 'md',
		hue,
		pixelated = false,
		eager = false,
		fallback = 'lucide:image-off',
		lightbox = false,
	}: {
		/** The image's address; empty or failed, the frame shows `fallback`. */
		src: string | null | undefined
		/** The image's alt text; "" for a decorative image. */
		alt: string
		/** The frame's aspect ratio, e.g. '1' or '16 / 9'. */
		ratio?: string
		/** A fixed width (a thumbnail); without it the frame fills its container. */
		size?: string
		/** `contain` shows the whole image; `cover` fills the frame and crops. Default: 'contain'. */
		fit?: 'contain' | 'cover'
		/** Room between the frame and the image (negative crops). Default: the built-in inset, or none with `bleed`. */
		inset?: string
		/** A full-bleed photo: the image fills the frame with no inset. */
		bleed?: boolean
		/** Fill the container's width, but never wider than this (e.g. '15rem'). */
		maxSize?: string
		/** Fill the container's width at `ratio`, but never taller than this (a hero, e.g. '17rem'). */
		maxHeight?: string
		/** The frame's corner radius; `full` for a round avatar. Default: 'md'. */
		radius?: 'sm' | 'md' | 'lg' | 'full'
		/** The backdrop: this hue's tint (@parasolui/tokens/hues). Without it the muted fill. */
		hue?: Hue
		/** Small pixel art: scale it up without smoothing. */
		pixelated?: boolean
		/** Load now, not when it nears the view (a hero above the fold). */
		eager?: boolean
		/** The icon a missing or failed image shows. */
		fallback?: IconName
		/** A double-click opens the picture in the lightbox (it is the thing itself, rule 96). */
		lightbox?: boolean
	} = $props()

	let phase = $state<'loading' | 'loaded' | 'failed'>('loading')
	// A new image starts over.
	$effect.pre(() => {
		void src
		phase = src ? 'loading' : 'failed'
	})

	function check(img: HTMLImageElement) {
		// Already in the cache: complete before the load event could be heard.
		if (img.complete) phase = img.naturalWidth ? 'loaded' : 'failed'
	}
</script>

<span
	class="parasol-media"
	data-state={phase}
	data-radius={radius}
	style:width={size ?? (maxSize || maxHeight ? '100%' : undefined)}
	style:max-width={maxSize}
	style:max-height={maxHeight}
	style:aspect-ratio={ratio}
	style:--media-backdrop={hue ? hueVar(hue, 'tint') : null}
	style:--media-inset={inset ?? (bleed ? '0%' : null)}
	{@attach lightbox && src && phase !== 'failed' ? opensLarge() : undefined}
>
	{#if src && phase !== 'failed'}
		{#key src}
			<img
				{src}
				{alt}
				class:pixelated
				style:object-fit={fit}
				loading={eager ? 'eager' : 'lazy'}
				decoding="async"
				fetchpriority={eager ? 'high' : 'auto'}
				draggable="false"
				onload={() => (phase = 'loaded')}
				onerror={() => (phase = 'failed')}
				{@attach check}
			/>
		{/key}
	{/if}
	{#if phase === 'failed'}
		<span class="parasol-media-fallback" role={alt ? 'img' : undefined} aria-label={alt || undefined}>
			<ParasolIcon name={fallback} class="parasol-media-icon" />
		</span>
	{/if}
</span>

<style>
	.parasol-media {
		--media-backdrop: var(--muted);
		--media-inset: var(--parasol-media-inset, 8%);
		position: relative;
		display: block;
		flex: none;
		overflow: hidden;
		background: var(--media-backdrop);
		container-type: inline-size;
	}
	.parasol-media[data-radius='sm'] {
		border-radius: var(--parasol-radius-4);
	}
	.parasol-media[data-radius='md'] {
		border-radius: var(--parasol-radius-8);
	}
	.parasol-media[data-radius='lg'] {
		border-radius: var(--parasol-radius-12);
	}
	.parasol-media[data-radius='full'] {
		border-radius: var(--parasol-radius-full);
	}
	.parasol-media[data-state='loading'] {
		animation: parasol-media-pulse 1.6s var(--parasol-ease-standard) infinite;
	}
	img {
		position: absolute;
		inset: var(--media-inset);
		width: calc(100% - 2 * var(--media-inset));
		height: calc(100% - 2 * var(--media-inset));
		/* Tailwind's preflight caps an img at its container, which pinned a negative-inset image
		   to the frame's left edge. */
		max-width: none;
		opacity: 0;
		transition: opacity var(--parasol-duration-base) var(--parasol-ease-standard);
		user-select: none;
	}
	[data-state='loaded'] img {
		opacity: 1;
	}
	img.pixelated {
		image-rendering: pixelated;
	}
	.parasol-media-fallback {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: var(--disabled-foreground);
	}
	.parasol-media-fallback :global(.parasol-media-icon) {
		width: clamp(0.875rem, 28cqi, 3rem);
		height: clamp(0.875rem, 28cqi, 3rem);
	}
	@keyframes parasol-media-pulse {
		50% {
			opacity: 0.6;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-media[data-state='loading'] {
			animation: none;
		}
		img {
			transition: none;
		}
	}
</style>
