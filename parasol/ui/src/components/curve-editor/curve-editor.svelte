<!--
  An easing curve editor: a cubic-bezier with two handles to drag, a dot that runs along
  it so you can see the timing, and a menu of named presets. The value is four numbers, as CSS's
  cubic-bezier(x1, y1, x2, y2); `cubicBezier(value)` from the same import turns it into an ease
  function. Drag a handle (Shift for round values, Cmd/Ctrl for a quarter of the speed), or focus
  it: Left and Right move its time, Up and Down its progress (Shift for ten steps), Home and End
  send its time to 0 or 1. Double-click the graph to go back to `reset`.

  The graph works as Chrome DevTools' cubic-bezier editor and cubic-bezier.com do: the 0–1 square
  keeps its size, with `headroom` (half a square by default) above and below it, where a curve that
  overshoots (a back ease) and its handles draw and drag past the square. The square's edges are
  marked 0 and 1. Only a handle dragged past the headroom rescales the view, once the drag ends
  (After Effects' graph editor fits its height the same way). Time stays within 0 to 1, as CSS
  requires. Search words: easing, bezier, timing function, tween, motion curve, overshoot.

    <SettingRow label="Door glide"><CurveEditor bind:value label="Door glide" reset={[0.25, 0.1, 0.25, 1]} /></SettingRow>
-->
<script lang="ts">
	import { clamp, dragPoint, onStep } from '../../scrub.js'
	import * as Select from '../select/index.js'
	import { cn } from '../../utils.js'
	import { motionReduced } from '../../motion/reduced.js'
	import { CURVE_PRESETS, cssBezier, cubicBezier, curveView, presetOf, type Bezier } from './bezier.js'

	let {
		value = $bindable([0.25, 0.1, 0.25, 1]),
		label,
		reset,
		presets = CURVE_PRESETS,
		preview = true,
		headroom = 0.5,
		disabled = false,
		class: className,
		onchange,
	}: {
		/** The curve as cubic-bezier's four numbers, [x1, y1, x2, y2]. Bindable. Default: [0.25, 0.1, 0.25, 1] (CSS `ease`). */
		value: Bezier
		/** The accessible name. */
		label: string
		/** The curve a double-click sets. */
		reset?: Bezier
		/** The named curves in the menu. */
		presets?: readonly { name: string; value: Bezier }[]
		/** A dot runs along the curve, again and again (not with reduced motion). */
		preview?: boolean
		/** Room above and below the 0–1 square, as a share of it, for a curve that overshoots. */
		headroom?: number
		/** Dims the editor; its handles, menu and double-click do nothing. */
		disabled?: boolean
		/** Classes added to the editor. */
		class?: string
		/** Called with the new curve on every change: a drag, a key, a preset or a reset. */
		onchange?: (value: Bezier) => void
	} = $props()

	const STEP = 0.01
	const X = { min: 0, max: 1, step: STEP }
	const Y = { min: -1, max: 2, step: STEP }

	// The progress the graph shows: the 0–1 square and its headroom, grown only for a handle past
	// the headroom, and fixed while a handle is dragged (it rescales once the drag ends).
	let dragging = $state(false)
	let shown = $state({ lo: -0.5, hi: 1.5 })
	$effect(() => {
		const view = curveView(value, headroom)
		if (!dragging) shown = view
	})
	const left = (x: number) => x * 100
	const top = (y: number) => ((shown.hi - y) / (shown.hi - shown.lo)) * 100
	const path = $derived(
		`M ${left(0)} ${top(0)} C ${left(value[0])} ${top(value[1])}, ${left(value[2])} ${top(value[3])}, ${left(1)} ${top(1)}`,
	)

	const preset = $derived(presetOf(value)?.name ?? '')
	const fmt = (n: number) => String(onStep(n, STEP))

	let graph = $state<HTMLElement | null>(null)

	function set(next: Bezier) {
		if (next.every((v, i) => v === value[i])) return
		value = next
		onchange?.(next)
	}
	function setHandle(h: 0 | 1, x: number, y: number) {
		const next = [...value] as Bezier
		next[h * 2] = clamp(x, X.min, X.max)
		next[h * 2 + 1] = clamp(y, Y.min, Y.max)
		set(next)
	}

	function press(e: PointerEvent, h: 0 | 1) {
		if (disabled || e.button !== 0 || !graph) return
		e.preventDefault()
		e.stopPropagation()
		;(e.currentTarget as HTMLElement).focus()
		const box = graph.getBoundingClientRect()
		dragging = true
		const perPx: [number, number] = [1 / (box.width || 1), -(shown.hi - shown.lo) / (box.height || 1)]
		dragPoint(e, { start: [value[h * 2], value[h * 2 + 1]], perPx, x: X, y: Y, set: (x, y) => setHandle(h, x, y) })
		const done = (ev: PointerEvent) => {
			if (ev.pointerId !== e.pointerId) return
			dragging = false
			window.removeEventListener('pointerup', done)
			window.removeEventListener('pointercancel', done)
		}
		window.addEventListener('pointerup', done)
		window.addEventListener('pointercancel', done)
	}

	function keys(e: KeyboardEvent, h: 0 | 1) {
		if (disabled) return
		const by = STEP * (e.shiftKey ? 10 : 1)
		const x = value[h * 2]
		const y = value[h * 2 + 1]
		if (e.key === 'Home') setHandle(h, 0, y)
		else if (e.key === 'End') setHandle(h, 1, y)
		else if (e.key === 'ArrowRight') setHandle(h, onStep(x + by, STEP), y)
		else if (e.key === 'ArrowLeft') setHandle(h, onStep(x - by, STEP), y)
		else if (e.key === 'ArrowUp') setHandle(h, x, onStep(y + by, STEP))
		else if (e.key === 'ArrowDown') setHandle(h, x, onStep(y - by, STEP))
		else return
		e.preventDefault()
	}

	// The running dot: time goes along x, the curve gives progress. A pause at each end.
	let t = $state(0)
	const ease = $derived(cubicBezier(value))
	$effect(() => {
		if (!preview || motionReduced()) return
		let frame = 0
		const start = performance.now()
		const RUN = 1200
		const REST = 500
		const tick = (now: number) => {
			const into = (now - start) % (RUN + REST)
			t = Math.min(1, into / RUN)
			frame = requestAnimationFrame(tick)
		}
		frame = requestAnimationFrame(tick)
		return () => cancelAnimationFrame(frame)
	})
	const handles = [
		{ h: 0 as const, name: 'start' },
		{ h: 1 as const, name: 'end' },
	]
</script>

<span class={cn('parasol-curve-editor flex flex-col gap-2', disabled && 'opacity-50', className)} role="group" aria-label={label}>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<span bind:this={graph} class="parasol-curve-graph" class:disabled style:--parasol-curve-span={1 + 2 * headroom} ondblclick={() => reset && !disabled && set([...reset])}>
		<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
			<rect class="parasol-curve-box" x="0" y={top(1)} width="100" height={top(0) - top(1)} />
			<line class="parasol-curve-edge" x1="0" y1={top(1)} x2="100" y2={top(1)} />
			<line class="parasol-curve-edge" x1="0" y1={top(0)} x2="100" y2={top(0)} />
			<line class="parasol-curve-arm" x1={left(0)} y1={top(0)} x2={left(value[0])} y2={top(value[1])} />
			<line class="parasol-curve-arm" x1={left(1)} y1={top(1)} x2={left(value[2])} y2={top(value[3])} />
			<path class="parasol-curve-line" d={path} />
		</svg>
		<span class="parasol-curve-mark top" style:top="{top(1)}%" aria-hidden="true">1</span>
		<span class="parasol-curve-mark bottom" style:top="{top(0)}%" aria-hidden="true">0</span>
		{#if preview && t > 0}
			<span class="parasol-curve-runner" style:left="{left(t)}%" style:top="{top(ease(t))}%" aria-hidden="true"></span>
		{/if}
		{#each handles as { h, name } (h)}
			<span
				class="parasol-curve-handle parasol-focus"
				style:left="{left(value[h * 2])}%"
				style:top="{top(value[h * 2 + 1])}%"
				role="slider"
				tabindex={disabled ? -1 : 0}
				aria-label="{label}, {name} handle"
				aria-roledescription="curve handle"
				aria-valuenow={value[h * 2]}
				aria-valuemin={0}
				aria-valuemax={1}
				aria-valuetext="time {fmt(value[h * 2])}, progress {fmt(value[h * 2 + 1])}"
				aria-disabled={disabled || undefined}
				onpointerdown={(e) => press(e, h)}
				onkeydown={(e) => keys(e, h)}
			></span>
		{/each}
	</span>
	<span class="flex items-center gap-2">
		<Select.Root
			type="single"
			value={preset}
			onValueChange={(name) => {
				const p = presets.find((q) => q.name === name)
				if (p) set([...p.value])
			}}
			{disabled}
		>
			<Select.Trigger size="sm" aria-label="{label} preset">{preset || 'Custom'}</Select.Trigger>
			<Select.Content>
				{#each presets as p (p.name)}<Select.Item value={p.name} label={p.name} />{/each}
			</Select.Content>
		</Select.Root>
		<code class="text-muted-foreground text-label tabular-nums">{cssBezier(value).slice('cubic-bezier'.length)}</code>
	</span>
</span>

<style>
	.parasol-curve-graph {
		position: relative;
		display: block;
		/* The 0–1 square is the graph's width wide and tall; the headroom adds to its height. */
		width: calc(var(--parasol-control-h-md) * 5);
		aspect-ratio: 1 / var(--parasol-curve-span, 2);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		touch-action: none;
		user-select: none;
		&.disabled {
			pointer-events: none;
		}
		svg {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			overflow: visible;
		}
	}
	.parasol-curve-box {
		fill: var(--muted);
	}
	/* The square's 0 and 1 lines: the curve and its handles may cross them into the headroom. */
	.parasol-curve-edge {
		stroke: var(--border);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	.parasol-curve-mark {
		position: absolute;
		font-size: var(--parasol-type-caption);
		line-height: 1;
		font-variant-numeric: tabular-nums;
		color: var(--subtle-foreground);
		pointer-events: none;
		/* 1 above its line at the start (where the curve sits low), 0 under its line at the end. */
		&.top {
			left: var(--parasol-space-1);
			translate: 0 calc(-100% - 2px);
		}
		&.bottom {
			right: var(--parasol-space-1);
			translate: 0 2px;
		}
	}
	.parasol-curve-arm {
		stroke: var(--muted-foreground);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	.parasol-curve-line {
		fill: none;
		stroke: var(--primary-text);
		stroke-width: 2;
		vector-effect: non-scaling-stroke;
	}
	.parasol-curve-handle,
	.parasol-curve-runner {
		position: absolute;
		translate: -50% -50%;
		border-radius: var(--parasol-radius-full);
	}
	.parasol-curve-handle {
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		border: 1px solid var(--primary-text);
		background: var(--background);
		cursor: grab;
		&:active {
			cursor: grabbing;
		}
	}
	.parasol-curve-runner {
		width: var(--parasol-space-2);
		height: var(--parasol-space-2);
		background: var(--primary-text);
		pointer-events: none;
	}
</style>
