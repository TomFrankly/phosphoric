<!--
  Draws any icon value: an icon from a set (in its colour), an emoji, or a picture. The one place
  a page's, a row's or a folder's icon is drawn, so a page header, the sidebar, breadcrumbs and
  data views all show it the same way. It's a square `size` across (1em by default, so it follows
  the text beside it); a picture fills it, cropped, with the small corners of an icon tile, drawn
  without smoothing when its source says it's pixel art (`isPixelArt`: a sprite).

    <Icon value={page.icon} size="1.25rem" />
    <Icon value="🚀" />                         a plain string works too: "lucide:house", an address
    <Icon value={row.icon}>{#snippet fallback()}<ParasolIcon name="lucide:file-text" />{/snippet}</Icon>

  Nothing is drawn for no icon (or one that isn't valid), unless there's a `fallback`. Hidden
  from screen readers unless it has a `label` (when nothing beside it names it).
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import ParasolIcon from '../../icon.svelte'
	import { iconOf, type IconLike } from '../../icon-value/value'
	import { isPixelArt } from '../../icon-value/sources'

	let {
		value,
		size = '1em',
		label,
		fallback,
		class: className = '',
		'data-testid': testid,
	}: {
		/** The icon: a value, or a string ("lucide:house", "🚀", an address). */
		value: IconLike
		/** Its width and height, any CSS length. */
		size?: string
		/** What it stands for, for a screen reader, when nothing beside it says. */
		label?: string
		/** Drawn when there's no icon. */
		fallback?: Snippet
		/** Classes added to the icon. */
		class?: string
		/** A test ID on the icon. */
		'data-testid'?: string
	} = $props()

	const icon = $derived(iconOf(value))
	const pixelArt = $derived(isPixelArt(icon))
	let failed = $state(false)
	$effect(() => {
		void icon
		failed = false
	})
</script>

{#if icon && !(icon.type === 'picture' && failed)}
	<span class="parasol-icon-value {className}" style:--parasol-icon-size={size} style:color={icon.type === 'icon' && icon.color ? `var(--parasol-hue-${icon.color}-text)` : undefined} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'} data-icon-type={icon.type} data-testid={testid}>
		{#if icon.type === 'icon'}
			<ParasolIcon name={icon.name} />
		{:else if icon.type === 'emoji'}
			<span class="parasol-icon-emoji">{icon.emoji}</span>
		{:else}
			<img src={icon.src} alt="" class:pixelated={pixelArt} draggable="false" decoding="async" referrerpolicy="no-referrer" onerror={() => (failed = true)} />
		{/if}
	</span>
{:else if fallback}
	{@render fallback()}
{/if}

<style>
	.parasol-icon-value {
		display: inline-grid;
		flex: none;
		place-items: center;
		width: var(--parasol-icon-size);
		height: var(--parasol-icon-size);
		line-height: 1;
		vertical-align: middle;
		:global(svg) {
			width: 100%;
			height: 100%;
		}
		img {
			width: 100%;
			height: 100%;
			object-fit: cover;
			border-radius: var(--parasol-radius-4);
		}
		img.pixelated {
			image-rendering: pixelated;
		}
	}
	/* An emoji's font draws it a little smaller than its em box: scaled to fill the square. */
	.parasol-icon-emoji {
		font-size: calc(var(--parasol-icon-size) * 0.92);
		font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;
		line-height: 1;
	}
</style>
