<!--
  @component
  Reposition for Paper Mode's desk picture, as a cover's: laid over the desk, drag the picture to
  move it, click to put that point in the middle of what shows, arrows nudge (⌘ for fine steps,
  Shift for big ones). Enter or Save keeps it, for that picture on every page (paperFocus); Escape
  or Cancel puts it back. The desk shows the draft while it's open: bind `focus` and give it to
  PaperDesk's own `focus`.

  The picture is cropped one way only (cover), so it moves only along the cropped side.

  ```svelte
  <PaperDesk {image} focus={editing ? draft : undefined} />
  {#if editing}<PaperReposition {image} bind:focus={draft} ondone={() => (editing = false)} />{/if}
  ```
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import type { PaperBackground } from './backgrounds.svelte'
	import { paperFocus, type PaperFocus } from './paper-focus.svelte'
	import { dragTravel, fine, snaps } from '../../scrub'

	let {
		image,
		focus = $bindable(),
		ondone,
		'data-testid': testid = 'paper-reposition',
	}: {
		/** The desk's picture being repositioned. */
		image: PaperBackground
		/** The draft, while it's open: the desk draws it. */
		focus?: PaperFocus
		/** Saved or canceled. */
		ondone: (saved: boolean) => void
		/** Test id on its root; its parts get it with a suffix (`-save`). Default: 'paper-reposition'. */
		'data-testid'?: string
	} = $props()

	const unit = (v: number) => Math.min(1, Math.max(0, v))
	// It starts from the picture's saved point; the picture doesn't change while it's open.
	let draft = $state<PaperFocus>(untrack(() => [...paperFocus.of(image.id)]))
	$effect(() => {
		focus = draft
	})

	// The picture's own size, for the crop: the background's if it says, else read from the file.
	let read = $state<{ src: string; width: number; height: number } | null>(null)
	const natural = $derived(image.width && image.height ? { width: image.width, height: image.height } : read?.src === image.src ? read : null)
	$effect(() => {
		if (image.width && image.height) return
		const src = image.src
		const img = new Image()
		img.onload = () => (read = { src, width: img.naturalWidth, height: img.naturalHeight })
		img.src = src
	})

	let root = $state<HTMLElement>()
	/** The picture's drawn size (background-size: cover) in a w×h box. */
	function coverSize(w: number, h: number) {
		const nw = natural?.width || w
		const nh = natural?.height || h
		const s = Math.max(w / nw, h / nh)
		return { dw: nw * s, dh: nh * s }
	}
	/** The picture's point (0..1) under a point of the box: background-position f puts the picture at f·(w − dw). */
	function pictureAt(x: number, y: number): PaperFocus {
		const r = root!.getBoundingClientRect()
		const { dw, dh } = coverSize(r.width, r.height)
		const along = (p: number, f: number, w: number, d: number) => (p - f * (w - d)) / d
		// Clicked: that point goes to the middle of the box, as far as the crop lets it.
		const to = (p: number, w: number, d: number) => (Math.abs(w - d) < 1 ? 0.5 : unit((p * d - w / 2) / (d - w)))
		return [to(along(x, draft[0], r.width, dw), r.width, dw), to(along(y, draft[1], r.height, dh), r.height, dh)]
	}

	let drag: { travel: ReturnType<typeof dragTravel>; last: { dx: number; dy: number }; at: { x: number; y: number }; moved: boolean; id: number } | null = null
	function down(e: PointerEvent) {
		if (e.button !== 0 && e.pointerType === 'mouse') return
		e.preventDefault()
		;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
		;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
		drag = { travel: dragTravel(e.clientX, e.clientY), last: { dx: 0, dy: 0 }, at: { x: e.clientX, y: e.clientY }, moved: false, id: e.pointerId }
	}
	function move(e: PointerEvent): void {
		if (!drag || e.pointerId !== drag.id) return
		if (e.pointerType === 'mouse' && !(e.buttons & 1)) return void (drag = null)
		if (Math.hypot(e.clientX - drag.at.x, e.clientY - drag.at.y) >= 3) drag.moved = true
		const total = drag.travel(e)
		const dx = total.dx - drag.last.dx
		const dy = total.dy - drag.last.dy
		drag.last = total
		// The picture follows the pointer: moving the point by df moves the picture by df·(w − dw).
		const r = root!.getBoundingClientRect()
		const { dw, dh } = coverSize(r.width, r.height)
		const by = (d: number, w: number, size: number) => (Math.abs(w - size) < 1 ? 0 : d / (w - size))
		draft = [unit(draft[0] + by(dx, r.width, dw)), unit(draft[1] + by(dy, r.height, dh))]
	}
	function up(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.id) return
		if (!drag.moved && e.type === 'pointerup') {
			const r = root!.getBoundingClientRect()
			draft = pictureAt(e.clientX - r.left, e.clientY - r.top)
		}
		drag = null
	}

	function save() {
		paperFocus.set(image.id, draft)
		ondone(true)
	}
	function cancel() {
		ondone(false)
	}
	function keys(e: KeyboardEvent) {
		const step = snaps(e) ? 0.1 : fine(e) ? 0.005 : 0.02
		const nudge = (dx: number, dy: number) => {
			draft = [unit(draft[0] + dx), unit(draft[1] + dy)]
		}
		const handled = {
			Enter: save,
			Escape: cancel,
			ArrowLeft: () => nudge(-step, 0),
			ArrowRight: () => nudge(step, 0),
			ArrowUp: () => nudge(0, -step),
			ArrowDown: () => nudge(0, step),
		}[e.key]
		if (!handled || e.altKey) return
		e.preventDefault()
		e.stopPropagation()
		handled()
	}
</script>

<div class="parasol-paper-reposition" data-testid={testid}>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (an application region takes its own keys and pointer) -->
	<div
		bind:this={root}
		class="parasol-paper-reposition-edit"
		role="application"
		tabindex="0"
		aria-roledescription="framing editor"
		aria-label="Reposition the background: drag to move it, click to center a point, arrows move it, Enter saves, Escape cancels"
		data-testid="{testid}-editor"
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={up}
		onlostpointercapture={up}
		onkeydown={keys}
		{@attach (el) => el.focus({ preventScroll: true })}>
		<span class="parasol-paper-reposition-hint">Drag to move · Click to center</span>
	</div>
	<div class="parasol-paper-reposition-tools" role="toolbar" aria-label="Reposition" data-testid="{testid}-tools">
		<button type="button" class="parasol-paper-reposition-btn" onclick={cancel} data-testid="{testid}-cancel">Cancel</button>
		<button type="button" class="parasol-paper-reposition-btn primary" onclick={save} data-testid="{testid}-save">Save</button>
	</div>
</div>

<style>
	.parasol-paper-reposition {
		position: absolute;
		inset: 0;
		z-index: 6;
	}
	.parasol-paper-reposition-edit {
		position: absolute;
		inset: 0;
		cursor: move;
		touch-action: none;
		outline: none;
		&:focus-visible {
			box-shadow: inset 0 0 0 var(--parasol-focus-ring-width) var(--parasol-focus-ring-color);
		}
	}
	.parasol-paper-reposition-hint {
		position: absolute;
		top: var(--parasol-space-2);
		left: 50%;
		translate: -50% 0;
		padding: 2px var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		background: color-mix(in oklch, var(--parasol-media-black) 55%, transparent);
		color: var(--parasol-media-white);
		font-size: var(--parasol-type-label);
		pointer-events: none;
	}
	/* The bar: a cover's Reposition bar, on the bottom right. */
	.parasol-paper-reposition-tools {
		position: absolute;
		right: var(--parasol-space-3);
		bottom: var(--parasol-space-3);
		display: flex;
		align-items: center;
		gap: 1px;
		padding: 2px;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-elevation-popover);
		font-size: var(--parasol-type-label);
	}
	.parasol-paper-reposition-btn {
		height: 1.5rem;
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		cursor: pointer;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
		&.primary {
			background: var(--primary-solid, var(--primary));
			color: var(--primary-solid-foreground, var(--primary-foreground));
			@media (hover: hover) {
				&:hover {
					background: var(--primary-solid-hover, var(--primary));
				}
			}
		}
	}
</style>
