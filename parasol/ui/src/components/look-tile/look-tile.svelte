<!--
  A small picture of a look (look.svelte.ts) in the theme on screen: the window, the sidebar and the
  main area with a few lines of text, in the look's tones, backdrop, panels, layout and edges.
  Made for preset pickers (TilePicker's preview), so a preset shows what it does before it's picked.

    <LookTile look={presetLook(p)} theme={look.theme} />
-->
<script lang="ts">
	import type { Theme } from '@parasolui/tokens/themes'
	import { lookColours, shownStrength, shownTone, type Look } from '../../look.svelte'
	import { STRENGTHS } from '../../look-contrast'

	let { look, theme }: {
		/** The look to draw: its tones, backdrop, panels, layout and edges. */
		look: Look
		/** The theme to draw it in, usually the one on screen. */
		theme?: Theme
	} = $props()

	const colours = $derived(lookColours(theme))
	const tone = (t: string | null) => (t ? `var(--parasol-tone-${t}-bg)` : null)
	const text = (t: string | null, fallback: string) => (t ? `var(--parasol-tone-${t}-fg)` : fallback)
	const win = $derived(colours ? shownTone(look.windowTone, theme) : null)
	const side = $derived(colours ? (look.sidebarTone === 'window' ? win : shownTone(look.sidebarTone, theme)) : null)
	const main = $derived(colours ? shownTone(look.mainTone, theme) : null)
	const strength = $derived(colours ? shownStrength(look, theme) : null)
	const alpha = $derived(strength ? `${Math.round(STRENGTHS[strength] * 100)}%` : '0%')
	const glass = $derived(colours && look.panels !== 'solid' && look.panelsOn !== 'menus')
	const sideFill = $derived(
		look.sidebarTone === 'window' && colours ? 'transparent' : glass ? `color-mix(in srgb, ${tone(side) ?? 'var(--sidebar)'} 72%, transparent)` : (tone(side) ?? 'var(--sidebar)'),
	)
	const pattern = $derived(colours && look.sidebarEffect !== 'none' ? look.sidebarEffect : undefined)
</script>

<div
	class="parasol-look-tile"
	data-layout={look.layout}
	data-edges={look.edges}
	data-backdrop={strength ? look.backdrop : undefined}
	style:--lt-window={tone(win) ?? 'var(--sidebar)'}
	style:--lt-island={tone(win)}
	style:--lt-side={sideFill}
	style:--lt-side-fg={text(side ?? (look.sidebarTone === 'window' ? win : null), 'var(--sidebar-foreground)')}
	style:--lt-main={tone(main) ?? 'var(--background)'}
	style:--lt-main-fg={text(main, 'var(--foreground)')}
	style:--lt-alpha={alpha}
	aria-hidden="true"
>
	<div class="parasol-look-tile-side" data-pattern={pattern}>
		<i></i><i></i><i class="on"></i><i></i>
	</div>
	<div class="parasol-look-tile-main">
		<i></i><i></i><i></i>
	</div>
</div>

<style>
	.parasol-look-tile {
		--lt-gap: 0px;
		--lt-backdrop: none;
		position: relative;
		display: grid;
		grid-template-columns: 34% 1fr;
		aspect-ratio: 16 / 10;
		inline-size: 100%;
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		background: var(--lt-backdrop), var(--lt-window);
		box-shadow: 0 0 0 1px var(--border);
	}
	.parasol-look-tile[data-backdrop='soft'] {
		--lt-backdrop: linear-gradient(135deg, color-mix(in srgb, var(--primary) var(--lt-alpha), transparent), color-mix(in srgb, var(--parasol-hue-sky) var(--lt-alpha), transparent));
	}
	.parasol-look-tile[data-backdrop='glow'] {
		--lt-backdrop: radial-gradient(120% 80% at 50% -10%, color-mix(in srgb, var(--primary) var(--lt-alpha), transparent), transparent 70%);
	}
	.parasol-look-tile:is([data-backdrop='mesh'], [data-backdrop='aurora']) {
		--lt-backdrop: radial-gradient(60% 60% at 12% 18%, color-mix(in srgb, var(--primary) var(--lt-alpha), transparent), transparent 72%),
			radial-gradient(60% 60% at 88% 30%, color-mix(in srgb, var(--parasol-hue-pink) var(--lt-alpha), transparent), transparent 72%),
			radial-gradient(70% 70% at 50% 105%, color-mix(in srgb, var(--parasol-hue-sky) var(--lt-alpha), transparent), transparent 72%);
	}
	.parasol-look-tile[data-layout='float'] {
		--lt-gap: var(--parasol-space-1-5);
		padding: var(--lt-gap) var(--lt-gap) var(--lt-gap) 0;
	}
	.parasol-look-tile[data-layout='inset'] {
		--lt-gap: var(--parasol-space-1-5);
		padding-block-start: var(--lt-gap);
	}
	/* Islands: both panes are cards on a darker frame. */
	.parasol-look-tile[data-layout='islands'] {
		--lt-gap: var(--parasol-space-1);
		gap: var(--lt-gap);
		padding: var(--lt-gap);
		background: var(--lt-backdrop), var(--lt-island, var(--color-parasol-island-frame));
	}
	.parasol-look-tile[data-layout='islands'] .parasol-look-tile-side {
		border-radius: var(--parasol-radius-6);
	}
	.parasol-look-tile-side,
	.parasol-look-tile-main {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-2) var(--parasol-space-1-5);
		min-inline-size: 0;
	}
	.parasol-look-tile-side {
		background: var(--lt-side);
		color: var(--lt-side-fg);
	}
	.parasol-look-tile-side[data-pattern]::before {
		content: '';
		position: absolute;
		inset: 50% 0 0;
		background: repeating-conic-gradient(color-mix(in srgb, var(--parasol-look-ink-away) 45%, transparent) 0 25%, transparent 0 50%) 0 0 / 2px 2px;
		mask: linear-gradient(transparent, #000);
	}
	/* Icons: the tile at a third of its size, so a few icons show in the tile's sidebar. */
	.parasol-look-tile-side[data-pattern='icons']::before {
		inset-block-start: 40%;
		background: color-mix(in srgb, var(--parasol-look-ink-away) 30%, transparent);
		mask:
			var(--parasol-look-icons-tile) left bottom / 60px 90px,
			linear-gradient(transparent, #000);
		mask-composite: intersect;
	}
	.parasol-look-tile-main {
		background: var(--lt-main);
		color: var(--lt-main-fg);
		box-shadow: inset 1px 0 0 var(--border);
	}
	.parasol-look-tile:not([data-layout='flush']) .parasol-look-tile-main {
		border-start-start-radius: var(--parasol-radius-6);
		box-shadow: 0 0 0 1px var(--border);
	}
	.parasol-look-tile:is([data-layout='float'], [data-layout='islands']) .parasol-look-tile-main {
		border-radius: var(--parasol-radius-6);
	}
	.parasol-look-tile[data-edges='lit'] .parasol-look-tile-main {
		box-shadow: inset 0 1px 0 var(--parasol-edge-hi), 0 0 0 1px var(--border);
	}
	.parasol-look-tile[data-edges='rim'] .parasol-look-tile-main {
		box-shadow: 0 0 0 1px var(--primary);
	}
	i {
		display: block;
		block-size: 3px;
		inline-size: 70%;
		border-radius: 2px;
		background: currentColor;
		opacity: 0.45;
	}
	i:nth-child(2n) {
		inline-size: 50%;
	}
	.parasol-look-tile-side i.on {
		opacity: 0.9;
	}
</style>
