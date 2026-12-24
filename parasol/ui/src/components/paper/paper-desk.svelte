<!--
  Paper mode's desk: the colour or painting behind the sheet. It fills its positioned parent,
  under the page (z-index 0, which the `[data-parasol-paper]` scroll container sits above), and never
  takes the pointer. The page shell puts it first in that parent:

    <div class="page" style="position: relative">
      <PaperDesk color={deskColor} image={paperBackground(deskImage)} motion={breathing} />
      <div class="scroll" data-parasol-paper>
        <article data-parasol-paper-sheet data-parasol-paper-tone="sepia">…</article>
      </div>
    </div>

  - **color** shows on its own, and while a picture loads (a picture shows only once it has loaded).
  - **image** changes crossfade over `--parasol-duration-slow` (220ms), instantly under reduced motion.
    A desk made with its picture already decoded (`preloadPaper`, or another desk showed it) shows
    it in its first frame, without a fade.
  - **focus** is the part of the picture kept in view where it's cropped; by default the picture's own,
    set with Reposition (`paperFocus`, kept per picture).
  - **motion** (on by default) draws the breathing painting (paper-motion.ts) over the picture where
    WebGL is available; `motionSettings` tunes it. Without WebGL the plain picture shows.
-->
<script lang="ts">
	import './paper.css'
	import { untrack } from 'svelte'
	import { cssColor, cssUrl } from '../../css-value'
	import type { PaperBackground } from './backgrounds.svelte'
	import { PAPER_DESK_DEFAULT_COLOR } from './desk-colors.palette'
	import { decodedPaper, preloadPaper } from './preload'
	import { paperFocus, type PaperFocus } from './paper-focus.svelte'
	import { createPaperMotion, paperMotionSupported, type PaperMotion, type PaperMotionSettings } from './paper-motion'

	let {
		color = PAPER_DESK_DEFAULT_COLOR,
		image = null,
		motion = true,
		motionSettings = {},
		focus,
	}: {
		/** The desk's color, a hex. */
		color?: string
		/** The picture on the desk, or null for the color alone. */
		image?: PaperBackground | null
		/** Draw the breathing painting over the picture. */
		motion?: boolean
		/** Tunes the breathing painting; left-out fields keep PAPER_MOTION_DEFAULTS. */
		motionSettings?: Partial<PaperMotionSettings>
		/** The part of the picture kept in view where it's cropped (0–1 across and down). Default: the picture's own, set with Reposition (paperFocus). */
		focus?: PaperFocus
	} = $props()
	const at = $derived(focus ?? paperFocus.of(image?.id))

	// Two layers: the one showing and the one the next picture loads into. Swapping which is
	// active crossfades them (both have an opacity transition). A desk made with its picture already
	// decoded (preload.ts: another desk showed it, or it was asked for ahead) shows it in its first
	// frame, with no fade: another page opened in this one's place keeps its painting on screen.
	const warm = untrack(() => {
		const src = image?.src ?? null
		const img = decodedPaper(src)
		return src && img ? { src, img } : null
	})
	let slots = $state<[string | null, string | null]>([warm?.src ?? null, null])
	let active = $state<0 | 1 | -1>(warm ? 0 : -1)
	let loaded = $state.raw<HTMLImageElement | null>(warm?.img ?? null)
	/** Shown at once as it was made: no fade in (the picture, and the breathing painting once drawn) until the picture changes. */
	let instant = $state(!!warm)

	$effect(() => {
		const src = image?.src ?? null
		if (!src) {
			instant = false
			active = -1
			loaded = null
			return
		}
		if (untrack(() => active !== -1 && slots[active as 0 | 1] === src)) {
			// Showing it already (made warm): it stays among the pictures kept.
			void preloadPaper(src).catch(() => {})
			return
		}
		let current = true
		preloadPaper(src).then(
			(img) => {
				if (!current || !img) return
				instant = false
				const next = untrack(() => active) === 0 ? 1 : 0
				slots[next] = src
				active = next
				loaded = img
			},
			() => {
				if (!current) return
				active = -1
				loaded = null
			},
		)
		return () => {
			current = false
		}
	})

	const supported = $derived(motion && paperMotionSupported())
	let canvas = $state<HTMLCanvasElement>()
	let player = $state.raw<PaperMotion | null>(null)
	let ready = $state(false)

	$effect(() => {
		if (!canvas) return
		// The settings are read untracked: a change goes through setSettings below, not a new context.
		const settings = untrack(() => $state.snapshot(motionSettings)) as Partial<PaperMotionSettings>
		const p = createPaperMotion(canvas, { settings, onready: (r) => (ready = r) })
		player = p
		return () => {
			p?.destroy()
			player = null
			ready = false
		}
	})

	$effect(() => {
		player?.setSettings($state.snapshot(motionSettings) as Partial<PaperMotionSettings>)
	})

	$effect(() => {
		player?.setImage(loaded)
	})
	$effect(() => {
		player?.setFocus(at)
	})
</script>

<div class="parasol-paper-desk" data-parasol-paper-desk data-instant={instant || undefined} aria-hidden="true" style:--parasol-paper-desk-color={cssColor(color)}>
	{#each slots as src, i (i)}
		<div
			class="parasol-paper-desk-layer"
			data-layer={i}
			data-active={active === i}
			style:background-image={src ? cssUrl(src) : undefined}
			style:background-position="{at[0] * 100}% {at[1] * 100}%"
		></div>
	{/each}
	{#if supported && image}
		<canvas bind:this={canvas} class="parasol-paper-desk-motion" data-ready={ready && active >= 0}></canvas>
	{/if}
</div>

<style>
	.parasol-paper-desk {
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		pointer-events: none;
		background-color: var(--parasol-paper-desk-color);
	}
	.parasol-paper-desk-layer,
	.parasol-paper-desk-motion {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		transition: opacity var(--parasol-duration-slow) var(--parasol-ease-standard);
	}
	.parasol-paper-desk-layer {
		background-size: cover;
		background-repeat: no-repeat;
	}
	.parasol-paper-desk-layer[data-active='true'],
	.parasol-paper-desk-motion[data-ready='true'] {
		opacity: 1;
	}
	.parasol-paper-desk-motion {
		display: block;
	}
	.parasol-paper-desk[data-instant] > .parasol-paper-desk-layer,
	.parasol-paper-desk[data-instant] > .parasol-paper-desk-motion {
		transition: none;
	}
</style>
