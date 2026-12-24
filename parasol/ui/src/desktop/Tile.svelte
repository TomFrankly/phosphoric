<!--
  A selectable tile: a picture over a name and a quiet caption, in a fixed-width card. Use it for
  a short row of things you pick one of (the studies for a painting, a theme, a template). The
  selected tile has the active fill and `aria-current`; hover never replaces it (rule 6). A
  disabled tile greys out (rule 57). The tile's width is `--parasol-tile-w` (default 6.5rem).

    <Tile name="Charmeleon" caption="Level 16" selected={here} onclick={pick}>
      {#snippet media()}<Media src={sprite} alt="" size="3.5rem" />{/snippet}
    </Tile>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'

	let {
		name,
		caption,
		media,
		selected = false,
		disabled = false,
		onclick,
	}: {
		/** The tile's name, under the picture. */
		name: string
		/** A quiet line under the name ("Level 16"). */
		caption?: string
		/** The picture at the top of the tile (a Media). */
		media: Snippet
		/** The one showing now: the active fill, `aria-current`, and a click does nothing. */
		selected?: boolean
		/** Grays the tile out and it can't be picked. */
		disabled?: boolean
		/** Called when the tile is picked. */
		onclick?: () => void
	} = $props()
</script>

<button type="button" class="parasol-tile" aria-current={selected ? 'true' : undefined} {disabled} onclick={() => !selected && onclick?.()}>
	{@render media()}
	<span class="parasol-tile-name">{name}</span>
	{#if caption}<span class="parasol-tile-caption">{caption}</span>{/if}
</button>

<style>
	.parasol-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		width: var(--parasol-tile-w, 6.5rem);
		padding: 0.5rem 0.25rem;
		border-radius: var(--parasol-radius-8);
		background: transparent;
		color: var(--foreground);
		text-align: center;
		cursor: pointer;
		@media (hover: hover) {
			&:hover:not(:disabled):not([aria-current]) {
				background: var(--parasol-tint-hover);
			}
		}
		&[aria-current] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
			cursor: default;
		}
		&:disabled {
			color: var(--disabled-foreground);
			cursor: default;
		}
	}
	.parasol-tile-name {
		font-weight: 500;
		color: var(--foreground-strong);
		overflow-wrap: anywhere;
	}
	.parasol-tile:disabled .parasol-tile-name {
		color: inherit;
	}
	.parasol-tile-caption {
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
</style>
