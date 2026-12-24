<!--
  Paper mode's desk, picked: a colour (Light and Dark rows) or a picture, in groups
  (the kit's Paintings, then any an app added with addPaperBackgrounds). Picking a colour clears
  the picture; picking the lit picture again clears it too. Pointing at a picture starts loading
  it, so it's ready by the click. For WritingSettings' Paper section.

    <PaperPicker bind:color bind:image />
-->
<script lang="ts">
	import { PAPER_DESK_COLORS, PAPER_DESK_DEFAULT_COLOR, paperBackgrounds, type PaperBackground } from '../paper'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'

	let {
		color = $bindable(PAPER_DESK_DEFAULT_COLOR),
		image = $bindable(null),
	}: {
		/** The desk's color (a hex). */
		color?: string
		/** The picture's id (a PaperBackground), or null for the color. */
		image?: string | null
	} = $props()

	const groups = $derived(paperBackgrounds())
	const loaded = new Set<string>()
	function warm(bg: PaperBackground) {
		if (loaded.has(bg.src)) return
		loaded.add(bg.src)
		const img = new Image()
		img.decoding = 'async'
		img.src = bg.src
	}
</script>

<div class="parasol-paper-picker" data-testid="paper-picker">
	<div class="parasol-paper-picker-row" role="radiogroup" aria-label="Desk color">
		{#each [...PAPER_DESK_COLORS.light, ...PAPER_DESK_COLORS.dark] as c (c.value)}
			<button
				type="button"
				role="radio"
				class="parasol-paper-swatch"
				style:background={c.value}
				aria-checked={!image && color.toLowerCase() === c.value.toLowerCase()}
				aria-label={c.label}
				onclick={() => ((color = c.value), (image = null))}
				data-testid="paper-color"
				{@attach shellTooltip({ text: c.label })}
			></button>
		{/each}
	</div>
	{#each groups as g (g.group)}
		<div class="parasol-paper-picker-group" role="radiogroup" aria-label={g.group}>
			<span class="parasol-paper-picker-label">{g.group}</span>
			<div class="parasol-paper-picker-thumbs">
				{#each g.backgrounds as bg (bg.id)}
					<button
						type="button"
						role="radio"
						class="parasol-paper-thumb"
						aria-checked={image === bg.id}
						aria-label={bg.label}
						onpointerenter={() => warm(bg)}
						onfocus={() => warm(bg)}
						onclick={() => (image = image === bg.id ? null : bg.id)}
						data-testid="paper-image"
						{@attach shellTooltip({ text: bg.credit ? `${bg.label}, ${bg.credit}` : bg.label })}
					>
						<img src={bg.thumb} alt="" loading="lazy" decoding="async" />
					</button>
				{/each}
			</div>
		</div>
	{/each}
</div>

<style>
	.parasol-paper-picker {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		padding-block: var(--parasol-space-1);
	}
	.parasol-paper-picker-row {
		display: grid;
		grid-template-columns: repeat(8, var(--parasol-space-6));
		gap: var(--parasol-space-2);
	}
	.parasol-paper-picker-label {
		display: block;
		margin-bottom: var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.parasol-paper-picker-thumbs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--parasol-space-12) * 2), 1fr));
		gap: var(--parasol-space-2);
	}
	.parasol-paper-swatch,
	.parasol-paper-thumb {
		border: 1px solid var(--border);
		cursor: pointer;
		padding: 0;
	}
	.parasol-paper-swatch {
		width: var(--parasol-space-6);
		height: var(--parasol-space-6);
		border-radius: 999px;
	}
	.parasol-paper-thumb {
		aspect-ratio: 16 / 10;
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		background: var(--muted);
	}
	.parasol-paper-thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.parasol-paper-swatch[aria-checked='true'],
	.parasol-paper-thumb[aria-checked='true'] {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.parasol-paper-swatch:focus-visible,
	.parasol-paper-thumb:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset);
	}
</style>
