<!--
  An XY pad: two linked numbers set by dragging a dot in a small square, such as an
  offset, a launch direction or a box corner. Each axis has its own range, step and unit, and a
  NumberField beside the pad types or drags it alone. Press anywhere in the pad to put the dot
  there, then drag (Shift for round values, Cmd/Ctrl for a quarter of the speed). With the dot
  focused, Left and Right move x, Up and Down move y (Shift for ten steps), Home and End send x to
  its ends; double-click the pad to go back to `reset`. y grows downward, as on screen, unless
  `yUp`. Search words: vec2, point, 2D slider, joystick, offset.

    <XYPad bind:value label="Offset" x={{ min: -50, max: 50, unit: 'px' }} y={{ min: -50, max: 50, unit: 'px' }} reset={[0, 0]} />
-->
<script lang="ts" module>
	export type XYAxis = { min: number; max: number; step?: number; unit?: string; /** Its name ("Ahead"); x and y when not given. */ label?: string }
</script>

<script lang="ts">
	import { clamp, dragPoint, onStep } from '../../scrub.js'
	import NumberField from '../number-field/number-field.svelte'
	import { cn } from '../../utils.js'

	let {
		value = $bindable([0, 0]),
		x,
		y,
		label,
		reset,
		yUp = false,
		fields = true,
		disabled = false,
		class: className,
		onchange,
	}: {
		/** The point as [x, y]. Bindable. */
		value: [number, number]
		/** The x axis: its min, max, step, unit and name. */
		x: XYAxis
		/** The y axis: its min, max, step, unit and name. */
		y: XYAxis
		/** The accessible name of the pad. */
		label: string
		/** The pair a double-click sets. */
		reset?: [number, number]
		/** y grows upward (a direction, a height) rather than downward (a screen offset). */
		yUp?: boolean
		/** Typed fields for x and y beside the pad. */
		fields?: boolean
		/** Turns the pad and its fields off. */
		disabled?: boolean
		/** Classes added to the pad's outer element. */
		class?: string
		/** Called with each new [x, y], dragged, stepped or typed. */
		onchange?: (value: [number, number]) => void
	} = $props()

	const xName = $derived(x.label ?? 'x')
	const yName = $derived(y.label ?? 'y')
	const share = (v: number, a: XYAxis) => clamp((v - a.min) / (a.max - a.min || 1), 0, 1)
	const left = $derived(share(value[0], x) * 100)
	const top = $derived((yUp ? 1 - share(value[1], y) : share(value[1], y)) * 100)
	const fmt = (v: number, a: XYAxis) => `${onStep(v, a.step ?? 0)}${a.unit ? ` ${a.unit}` : ''}`

	let pad = $state<HTMLElement | null>(null)
	let dot = $state<HTMLElement | null>(null)

	function set(nx: number, ny: number) {
		const next: [number, number] = [clamp(nx, x.min, x.max), clamp(ny, y.min, y.max)]
		if (next[0] === value[0] && next[1] === value[1]) return
		value = next
		onchange?.(next)
	}

	function press(e: PointerEvent) {
		if (disabled || e.button !== 0 || !pad) return
		e.preventDefault()
		dot?.focus()
		const box = pad.getBoundingClientRect()
		const perPx: [number, number] = [(x.max - x.min) / (box.width || 1), ((y.max - y.min) / (box.height || 1)) * (yUp ? -1 : 1)]
		// A press away from the dot puts it there; a drag then moves it from where it is.
		if (e.target !== dot) {
			const sx = (e.clientX - box.left) / (box.width || 1)
			const sy = (e.clientY - box.top) / (box.height || 1)
			const at = (s: number, a: XYAxis) => onStep(a.min + clamp(s, 0, 1) * (a.max - a.min), a.step ?? 0)
			set(at(sx, x), at(yUp ? 1 - sy : sy, y))
		}
		dragPoint(e, { start: [value[0], value[1]], perPx, x, y, set })
	}

	function keys(e: KeyboardEvent) {
		if (disabled) return
		const big = e.shiftKey ? 10 : 1
		const sx = x.step || (x.max - x.min) / 100
		const sy = (y.step || (y.max - y.min) / 100) * (yUp ? 1 : -1)
		const moves: Record<string, [number, number]> = {
			ArrowRight: [sx, 0],
			ArrowLeft: [-sx, 0],
			ArrowUp: [0, sy],
			ArrowDown: [0, -sy],
		}
		if (e.key === 'Home') set(x.min, value[1])
		else if (e.key === 'End') set(x.max, value[1])
		else if (moves[e.key]) {
			const [dx, dy] = moves[e.key]
			set(onStep(value[0] + dx * big, x.step ?? 0), onStep(value[1] + dy * big, y.step ?? 0))
		} else return
		e.preventDefault()
	}

	function dblclick() {
		if (disabled || !reset) return
		window.getSelection()?.removeAllRanges()
		set(reset[0], reset[1])
	}
</script>

<span class={cn('parasol-xy-pad flex items-center gap-2', disabled && 'opacity-50', className)}>
	<!-- The dot is the control (it takes the keys); a press anywhere on the pad moves it there. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<span bind:this={pad} class="parasol-xy-pad-area" class:disabled onpointerdown={press} ondblclick={dblclick}>
		<span class="parasol-xy-pad-cross" style:left="{left}%" aria-hidden="true"></span>
		<span class="parasol-xy-pad-cross is-y" style:top="{top}%" aria-hidden="true"></span>
		<span
			bind:this={dot}
			class="parasol-xy-pad-dot parasol-focus"
			style:left="{left}%"
			style:top="{top}%"
			role="slider"
			tabindex={disabled ? -1 : 0}
			aria-label={label}
			aria-roledescription="XY pad"
			aria-valuenow={value[0]}
			aria-valuemin={x.min}
			aria-valuemax={x.max}
			aria-valuetext="{xName} {fmt(value[0], x)}, {yName} {fmt(value[1], y)}"
			aria-disabled={disabled || undefined}
			onkeydown={keys}
		></span>
	</span>
	{#if fields}
		<span class="flex flex-col gap-1">
			<NumberField value={value[0]} onchange={(n) => set(n, value[1])} min={x.min} max={x.max} step={x.step} unit={x.unit} {disabled} reset={reset?.[0]} label="{label}, {xName}" />
			<NumberField value={value[1]} onchange={(n) => set(value[0], n)} min={y.min} max={y.max} step={y.step} unit={y.unit} {disabled} reset={reset?.[1]} label="{label}, {yName}" />
		</span>
	{/if}
</span>

<style>
	.parasol-xy-pad-area {
		position: relative;
		display: block;
		flex: none;
		width: calc(var(--parasol-control-h-md) * 2 + var(--parasol-space-1));
		aspect-ratio: 1;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--muted);
		cursor: crosshair;
		touch-action: none;
		user-select: none;
		&.disabled {
			cursor: default;
			pointer-events: none;
		}
	}
	.parasol-xy-pad-cross {
		position: absolute;
		inset-block: 0;
		width: 1px;
		background: var(--border);
		pointer-events: none;
		&.is-y {
			inset-block: auto;
			inset-inline: 0;
			width: auto;
			height: 1px;
		}
	}
	.parasol-xy-pad-dot {
		position: absolute;
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		translate: -50% -50%;
		border: 1px solid var(--primary-text);
		border-radius: var(--parasol-radius-full);
		background: var(--background);
		cursor: grab;
		&:active {
			cursor: grabbing;
		}
	}
</style>
