<!--
  Any color as hex: a color well that opens a Popover with a saturation and brightness field, a
  hue bar, the hex code and, where the browser has one, Pick from Screen (the eyedropper).
  Optional `swatches` sit above the field as presets. Unlike HuePicker (the categorical token
  hues), this takes any color: a speaker's caption color, a chart series, a brand color.
  Search words: color well, color input, hex picker, eyedropper, swatch.

    <ColorPicker bind:value={color} label="Caption color" />
    <ColorPicker value={c} label="Fill" swatches={['#e11d48', '#2563eb']} onpick={(hex) => (c = hex)} />

  `onpick` comes with every change, continuously while dragging. Each gesture (a drag, a burst of
  arrow keys, a typed code, a swatch, the eyedropper) starts with `onpickstart` and ends with
  `onpickend`, so an app can make one undo step for it. The field and the hue bar are sliders:
  the arrows move them, Shift for bigger steps.

  `look="field"` (default) is a field-like button with the swatch and the hex code; `look="swatch"`
  is the swatch alone. A `trigger` snippet replaces the button: spread its props on your own.
-->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import * as Popover from '../popover/index.js'
	import { Button } from '../button/index.js'
	import { Input } from '../input/index.js'
	import ParasolIcon from '../../icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { cn } from '../../utils.js'
	import { hexToHsv, hsvToHex, parseHex, type Hsv } from './color.js'

	let {
		// palette-data: black, the color with no value given
		value = $bindable('#000000'),
		label,
		open = $bindable(false),
		swatches = [],
		look = 'field',
		mixed = false,
		disabled = false,
		class: className,
		trigger,
		content,
		onpick,
		onpickstart,
		onpickend,
	}: {
		/** The color as hex ("#33aaff"). Bindable. */
		value?: string
		/** The accessible name ("Caption color"); the sliders and the hex field are named after it. */
		label: string
		/** The popover is open. Bindable. */
		open?: boolean
		/** Preset colors (hex) shown above the field; the current one is pressed. */
		swatches?: readonly string[]
		/** The default button: `field` is the swatch and the hex code, `swatch` the swatch alone. */
		look?: 'field' | 'swatch'
		/** The edited items differ: the button says Mixed until a color is picked. */
		mixed?: boolean
		/** Turns the button off, so the popover can't open. */
		disabled?: boolean
		/** The default button's classes. */
		class?: string
		/** Your own button in place of the default one: spread `props` on it. */
		trigger?: Snippet<[Record<string, unknown>]>
		/** Extra attributes for the popover (a class, a data attribute). */
		content?: { class?: string } & Record<string, unknown>
		/** Every change, continuously while dragging. */
		onpick?: (hex: string) => void
		/** Before the first change of a drag, key burst, typed code, swatch or eyedropper pick. */
		onpickstart?: () => void
		/** After that gesture's last change, with the color it ended on. */
		onpickend?: (hex: string) => void
	} = $props()

	const upper = (hex: string) => hex.replace(/^#/, '').toUpperCase()

	let hsv = $state<Hsv>(hexToHsv(untrack(() => value)))
	$effect.pre(() => {
		const v = value
		untrack(() => {
			// Keep the hue while the color is gray or black, so dragging to a corner doesn't reset it.
			if (hsvToHex(hsv) === parseHex(v)) return
			const next = hexToHsv(v)
			hsv = next.s === 0 || next.v === 0 ? { ...next, h: hsv.h } : next
		})
	})
	let typed = $state('')
	$effect.pre(() => {
		typed = upper(value)
	})

	// palette-data: black, for a value that isn't a hex color
	const current = $derived(parseHex(value) ?? '#000000')
	const hueHex = $derived(hsvToHex({ h: hsv.h, s: 1, v: 1 }))
	const pct = (n: number) => Math.round(n * 100)
	const hasDropper = typeof window !== 'undefined' && 'EyeDropper' in window

	// One gesture: onpickstart before its first change, onpickend after its last.
	let picking = false
	function begin() {
		if (picking) return
		picking = true
		onpickstart?.()
	}
	function end() {
		if (!picking) return
		picking = false
		onpickend?.(current)
	}
	function pick(hex: string) {
		if (hex === current) return
		value = hex
		onpick?.(hex)
	}
	function send(next: Hsv) {
		hsv = next
		pick(hsvToHex(next))
	}
	/** A change that is a whole gesture by itself. */
	function once(hex: string) {
		begin()
		pick(hex)
		end()
	}

	function drag(e: PointerEvent, at: (x: number, y: number) => Hsv) {
		if (e.button !== 0) return
		const el = e.currentTarget as HTMLElement
		el.setPointerCapture?.(e.pointerId)
		el.focus()
		begin()
		const move = (ev: PointerEvent) => {
			const r = el.getBoundingClientRect()
			const x = Math.min(1, Math.max(0, (ev.clientX - r.left) / (r.width || 1)))
			const y = Math.min(1, Math.max(0, (ev.clientY - r.top) / (r.height || 1)))
			send(at(x, y))
		}
		move(e)
		const stop = () => {
			el.removeEventListener('pointermove', move)
			el.removeEventListener('pointerup', stop)
			el.removeEventListener('pointercancel', stop)
			end()
		}
		el.addEventListener('pointermove', move)
		el.addEventListener('pointerup', stop)
		el.addEventListener('pointercancel', stop)
	}
	const fieldAt = (x: number, y: number): Hsv => ({ h: hsv.h, s: x, v: 1 - y })
	const hueAt = (x: number): Hsv => ({ ...hsv, h: Math.min(359.9, x * 360) })

	const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
	function fieldKey(e: KeyboardEvent) {
		const step = e.shiftKey ? 0.1 : 0.01
		const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
		const m = moves[e.key]
		if (!m) return
		e.preventDefault()
		begin()
		send({ ...hsv, s: clamp01(hsv.s + m[0] * step), v: clamp01(hsv.v + m[1] * step) })
	}
	function hueKey(e: KeyboardEvent) {
		const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
		const to = e.key === 'Home' ? 0 : e.key === 'End' ? 359 : null
		if (!dir && to === null) return
		e.preventDefault()
		begin()
		send({ ...hsv, h: to ?? (hsv.h + dir * (e.shiftKey ? 15 : 1) + 360) % 360 })
	}

	function commitTyped() {
		const hex = parseHex(typed)
		if (hex) once(hex)
		typed = upper(current)
	}

	async function eyedrop() {
		try {
			const Dropper = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
			const { sRGBHex } = await new Dropper().open()
			const hex = parseHex(sRGBHex)
			if (hex) once(hex)
		} catch {
			// Escape: nothing picked.
		}
	}

	const shown = $derived(mixed ? 'Mixed' : `#${upper(current)}`)
</script>

<Popover.Root bind:open>
	<Popover.Trigger {disabled}>
		{#snippet child({ props })}
			{#if trigger}
				{@render trigger(props)}
			{:else if look === 'swatch'}
				<Button {...props} variant="ghost" size="icon-sm" class={cn('parasol-color-picker-button', className)} aria-label="{label}: {shown}" {@attach shellTooltip(label)}>
					<span class="parasol-color-picker-well" class:mixed style:--well={mixed ? 'transparent' : current}></span>
				</Button>
			{:else}
				<Button {...props} variant="outline" class={cn('parasol-color-picker-button justify-start gap-2 rounded-lg px-2 font-normal', className)} aria-label="{label}: {shown}">
					<span class="parasol-color-picker-well" class:mixed style:--well={mixed ? 'transparent' : current}></span>
					<span class={cn('truncate', mixed ? 'text-muted-foreground' : 'font-mono tabular-nums')}>{shown}</span>
				</Button>
			{/if}
		{/snippet}
	</Popover.Trigger>
	<Popover.Content {...content} class={cn('w-60 gap-2 p-2', content?.class)} align="start" aria-label={label}>
		{#if swatches.length}
			<div class="parasol-color-picker-swatches" role="group" aria-label="{label}: presets">
				{#each swatches as s (s)}
					{@const hex = parseHex(s)}
					{#if hex}
						<button type="button" class="parasol-color-picker-chip parasol-focus" aria-pressed={!mixed && hex === current} aria-label="#{upper(hex)}" style:--well={hex} onclick={() => once(hex)} {@attach shellTooltip(`#${upper(hex)}`)}></button>
					{/if}
				{/each}
			</div>
		{/if}
		<div
			class="parasol-color-picker-field parasol-focus"
			style:--hue={hueHex}
			role="slider"
			tabindex="0"
			aria-label="{label}: saturation and brightness"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={pct(hsv.s)}
			aria-valuetext="Saturation {pct(hsv.s)}%, brightness {pct(hsv.v)}%"
			onpointerdown={(e) => drag(e, fieldAt)}
			onkeydown={fieldKey}
			onkeyup={end}
			onblur={end}
		>
			<span class="parasol-color-picker-thumb" style:left="{hsv.s * 100}%" style:top="{(1 - hsv.v) * 100}%" style:--well={current}></span>
		</div>
		<div
			class="parasol-color-picker-hue parasol-focus"
			role="slider"
			tabindex="0"
			aria-label="{label}: hue"
			aria-valuemin={0}
			aria-valuemax={360}
			aria-valuenow={Math.round(hsv.h)}
			aria-valuetext="Hue {Math.round(hsv.h)}°"
			onpointerdown={(e) => drag(e, (x) => hueAt(x))}
			onkeydown={hueKey}
			onkeyup={end}
			onblur={end}
		>
			<span class="parasol-color-picker-thumb" style:left="{(hsv.h / 360) * 100}%" style:top="50%" style:--well={hueHex}></span>
		</div>
		<div class="flex items-center gap-1">
			{#if hasDropper}
				<Button variant="ghost" size="icon-sm" aria-label="Pick from Screen" onclick={eyedrop} {@attach shellTooltip('Pick from Screen')}>
					<ParasolIcon name="lucide:pipette" />
				</Button>
			{/if}
			<label class="text-muted-foreground text-label flex min-w-0 flex-1 items-center gap-1">
				<span aria-hidden="true">#</span>
				<!-- field-ok: the picker's control row, the height of its eyedropper and swatch buttons. -->
				<Input
					bind:value={typed}
					class="h-7 px-1.5 font-mono uppercase tabular-nums"
					maxlength={7}
					spellcheck={false}
					autocomplete="off"
					aria-label="{label}: hex code"
					onblur={commitTyped}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault()
							commitTyped()
						}
					}}
				/>
			</label>
		</div>
	</Popover.Content>
</Popover.Root>

<style>
	.parasol-color-picker-well {
		flex: none;
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		border-radius: var(--parasol-radius-4);
		background: var(--well);
		box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--foreground) 15%, transparent);
		&.mixed {
			background: linear-gradient(135deg, transparent 45%, var(--muted-foreground) 45% 55%, transparent 55%);
		}
	}
	.parasol-color-picker-swatches {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1);
	}
	.parasol-color-picker-chip {
		width: var(--parasol-control-h-xs);
		height: var(--parasol-control-h-xs);
		border-radius: var(--parasol-radius-6);
		background: var(--well);
		box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--foreground) 15%, transparent);
		cursor: pointer;
		&[aria-pressed='true'] {
			box-shadow:
				inset 0 0 0 1px color-mix(in oklab, var(--foreground) 15%, transparent),
				0 0 0 var(--parasol-space-0-5) var(--background),
				0 0 0 var(--parasol-space-1) var(--foreground);
		}
	}
	.parasol-color-picker-field,
	.parasol-color-picker-hue {
		position: relative;
		touch-action: none;
		user-select: none;
		border-radius: var(--parasol-radius-6);
		box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--foreground) 12%, transparent);
	}
	.parasol-color-picker-field {
		aspect-ratio: 4 / 3;
		cursor: crosshair;
		background:
			linear-gradient(to top, var(--parasol-media-black), transparent),
			linear-gradient(to right, var(--parasol-media-white), transparent),
			var(--hue);
	}
	.parasol-color-picker-hue {
		height: var(--parasol-space-3);
		cursor: pointer;
		/* palette-data: the hue wheel's six stops, the same in every theme */
		background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
	}
	.parasol-color-picker-thumb {
		position: absolute;
		width: var(--parasol-space-3-5);
		height: var(--parasol-space-3-5);
		border-radius: var(--parasol-radius-full);
		translate: -50% -50%;
		background: var(--well);
		box-shadow:
			0 0 0 var(--parasol-space-0-5) var(--parasol-media-white),
			var(--parasol-shadow-part-icon-chip);
		pointer-events: none;
	}
</style>
