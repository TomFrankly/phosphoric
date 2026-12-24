<!--
  The timer's dial, a kitchen timer: drag the hand round to set 1 to 180 minutes
  (whole minutes, while the hand moves smoothly); three rings fill for the first, second and third
  hour; 60 ticks, longer every 5. Minute and second fields under it select on focus and pad on
  blur. Start and Cancel under them, and Play sounds when the app has sounds.

    <TimerDial bind:seconds onstart={(s) => timer.start(s)} oncancel={close} bind:sound />

  Keys: the dial is a slider (arrows ±1 minute, Page Up/Down ±5, Home 1, End 180). Between the
  fields and buttons the arrow keys move as they're laid out; Enter starts (not on Cancel or the
  switch). `readonly` shows a time without letting it change (the resume prompt). The ring
  colours are --parasol-timer-ring-1…3, the theme's green at three strengths, stronger in dark
  themes; an app can set its own.
-->
<script lang="ts">
	import { Button } from '../button'
	import { Switch } from '../switch'
	import { Input } from '../input'
	import ParasolIcon from '../../icon.svelte'
	import { TIMER_MAX_MINUTES, TIMER_MIN_MINUTES, timerSeconds } from './timer.svelte'

	let {
		seconds = $bindable(1500),
		readonly = false,
		sound = $bindable(),
		onstart,
		oncancel,
		label = 'Timer length',
		class: className = '',
		'data-testid': testid = 'timer-dial',
	}: {
		/** The length, in seconds (60 to 10800). */
		seconds?: number
		/** Shows the time; nothing can change it. */
		readonly?: boolean
		/** Play sounds: a switch when bound, none when left out. */
		sound?: boolean
		/** Shows Start; gets the length set. */
		onstart?: (seconds: number) => void
		/** Shows Cancel. */
		oncancel?: () => void
		/** The dial's name for screen readers. */
		label?: string
		/** Classes added to the dial's root element. */
		class?: string
		/** Test id on the dial's root; its buttons get it with `-start`, `-cancel` and `-sound` after it. Default: 'timer-dial'. */
		'data-testid'?: string
	} = $props()

	const C = 110
	const MIN_SWEEP = TIMER_MIN_MINUTES * 6
	const MAX_SWEEP = TIMER_MAX_MINUTES * 6
	const RINGS = [66, 58, 50]

	const ticks = Array.from({ length: 60 }, (_, i) => {
		const r = ((i * 6 - 90) * Math.PI) / 180
		const major = i % 5 === 0
		const inner = major ? 72 : 78
		return { major, x1: C + Math.cos(r) * inner, y1: C + Math.sin(r) * inner, x2: C + Math.cos(r) * 88, y2: C + Math.sin(r) * 88 }
	})

	const polar = (radius: number, deg: number) => {
		const r = ((deg - 90) * Math.PI) / 180
		return { x: C + Math.cos(r) * radius, y: C + Math.sin(r) * radius }
	}
	function sector(sweep: number, radius: number): string {
		const s = Math.max(0, Math.min(359.99, sweep))
		if (s <= 0) return ''
		const a = polar(radius, 0)
		const b = polar(radius, s)
		return `M ${C} ${C} L ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${radius} ${radius} 0 ${s > 180 ? 1 : 0} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)} Z`
	}

	const minutes = $derived(seconds / 60)
	const rings = $derived(RINGS.map((r, i) => sector((minutes - i * 60) * 6, r)))
	// While dragging, the hand follows the pointer; the value snaps to whole minutes.
	let sweep = $state<number | null>(null)
	const hand = $derived((sweep ?? seconds / 10) % 360)

	const pad = (n: number) => String(n).padStart(2, '0')
	const minText = (s: number) => (Math.floor(s / 60) >= 100 ? String(Math.floor(s / 60)) : pad(Math.floor(s / 60)))
	let minField = $state('')
	let secField = $state('')
	let editing = $state(false)
	$effect(() => {
		if (editing) return
		minField = minText(seconds)
		secField = pad(seconds % 60)
	})

	const digits = (v: string, max: number) => {
		const n = parseInt(v.replace(/\D/g, ''), 10)
		return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0
	}
	function fromFields() {
		seconds = timerSeconds(digits(minField, TIMER_MAX_MINUTES) * 60 + digits(secField, 59))
	}

	// Leaving a field: take what was typed and pad it ("5" → "05:00").
	function settle() {
		editing = false
		if (readonly) return
		fromFields()
		minField = minText(seconds)
		secField = pad(seconds % 60)
	}

	function set(next: number) {
		if (readonly) return
		seconds = timerSeconds(next)
	}

	// Dragging round the dial (the change in angle, so it winds past 60 minutes).
	let svg = $state<SVGSVGElement | null>(null)
	let lastAngle: number | null = null
	const angleOf = (e: PointerEvent) => {
		const box = svg?.getBoundingClientRect()
		if (!box) return 0
		const raw = (Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2)) * 180) / Math.PI
		return (raw + 450) % 360
	}
	function down(e: PointerEvent) {
		if (readonly || e.button !== 0) return
		e.preventDefault()
		svg?.focus()
		svg?.setPointerCapture?.(e.pointerId)
		lastAngle = angleOf(e)
		sweep = Math.max(MIN_SWEEP, Math.min(MAX_SWEEP, seconds / 10))
	}
	function move(e: PointerEvent) {
		if (sweep === null || lastAngle === null) return
		const a = angleOf(e)
		let d = a - lastAngle
		if (d > 180) d -= 360
		if (d < -180) d += 360
		lastAngle = a
		sweep = Math.max(MIN_SWEEP, Math.min(MAX_SWEEP, sweep + d))
		set(Math.round(sweep / 6) * 60)
	}
	function up() {
		sweep = null
		lastAngle = null
	}

	function dialKey(e: KeyboardEvent) {
		if (readonly) return
		const m = Math.round(seconds / 60)
		const next: Record<string, number> = { ArrowUp: m + 1, ArrowRight: m + 1, ArrowDown: m - 1, ArrowLeft: m - 1, PageUp: m + 5, PageDown: m - 5, Home: TIMER_MIN_MINUTES, End: TIMER_MAX_MINUTES }
		if (!(e.key in next)) return
		e.preventDefault()
		e.stopPropagation()
		set(next[e.key] * 60)
	}

	// The focus grid: minutes, seconds / Start, Cancel / Play sounds.
	let minEl = $state<HTMLInputElement | null>(null)
	let secEl = $state<HTMLInputElement | null>(null)
	let startEl = $state<HTMLButtonElement | null>(null)
	let cancelEl = $state<HTMLButtonElement | null>(null)
	let soundEl = $state<HTMLButtonElement | null>(null)
	const grid = $derived([
		[minEl, secEl],
		[startEl ?? cancelEl, cancelEl ?? startEl],
		[soundEl, soundEl],
	])
	function gridKey(e: KeyboardEvent) {
		const at = document.activeElement
		if (e.key === 'Enter' && onstart && at !== cancelEl && at !== soundEl && at !== svg) {
			e.preventDefault()
			if (editing) fromFields()
			onstart(seconds)
			return
		}
		const step: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }
		const d = step[e.key]
		if (!d || at === svg) return
		const rows = grid.filter((row) => row.some(Boolean))
		const r = rows.findIndex((row) => row.includes(at as never))
		if (r < 0) return
		const c = Math.max(0, rows[r].indexOf(at as never))
		const target = rows[r + d[0]]?.[Math.max(0, Math.min(1, c + d[1]))] ?? null
		if (!target || target === at) return
		e.preventDefault()
		target.focus()
		if (target instanceof HTMLInputElement) target.select()
	}

	const valueText = $derived(`${Math.floor(seconds / 60)} ${Math.floor(seconds / 60) === 1 ? 'minute' : 'minutes'}${seconds % 60 ? ` ${seconds % 60} seconds` : ''}`)
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="parasol-timer-dial {className}" data-testid={testid} onkeydown={gridKey}>
	<svg
		bind:this={svg}
		class="parasol-timer-dial-face parasol-focus"
		class:readonly
		class:dragging={sweep !== null}
		viewBox="13 13 194 194"
		role="slider"
		tabindex={readonly ? -1 : 0}
		aria-label={label}
		aria-valuemin={TIMER_MIN_MINUTES}
		aria-valuemax={TIMER_MAX_MINUTES}
		aria-valuenow={Math.round(seconds / 60)}
		aria-valuetext={valueText}
		aria-readonly={readonly}
		data-testid="{testid}-face"
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={up}
		onkeydown={dialKey}
	>
		<circle cx={C} cy={C} r="96" class="parasol-timer-shell" />
		<circle cx={C} cy={C} r="90" class="parasol-timer-face" />
		{#each rings as d, i (i)}
			{#if d}<path {d} class="parasol-timer-ring" style:fill="var(--parasol-timer-ring-{i + 1})" data-testid="{testid}-ring-{i + 1}" />{/if}
		{/each}
		{#each ticks as t, i (i)}
			<line x1={t.x1.toFixed(2)} y1={t.y1.toFixed(2)} x2={t.x2.toFixed(2)} y2={t.y2.toFixed(2)} class="parasol-timer-tick" class:major={t.major} />
		{/each}
		<line x1={C} y1={C} x2={C} y2="42" class="parasol-timer-hand" transform="rotate({hand.toFixed(2)} {C} {C})" data-testid="{testid}-hand" />
		<circle cx={C} cy={C} r="7" class="parasol-timer-cap" />
	</svg>

	<div class="parasol-timer-fields">
		<Input
			bind:ref={minEl}
			bind:value={minField}
			class="parasol-timer-field h-9 px-1 text-center text-heading tabular-nums"
			type="text"
			inputmode="numeric"
			maxlength={3}
			aria-label={readonly ? 'Minutes left' : 'Minutes'}
			{readonly}
			data-testid="{testid}-minutes"
			onfocus={(e) => {
				editing = !readonly
				e.currentTarget.select()
			}}
			oninput={fromFields}
			onblur={settle}
		/>
		<span class="parasol-timer-colon" aria-hidden="true">:</span>
		<Input
			bind:ref={secEl}
			bind:value={secField}
			class="parasol-timer-field h-9 px-1 text-center text-heading tabular-nums"
			type="text"
			inputmode="numeric"
			maxlength={2}
			aria-label={readonly ? 'Seconds left' : 'Seconds'}
			{readonly}
			data-testid="{testid}-seconds"
			onfocus={(e) => {
				editing = !readonly
				e.currentTarget.select()
			}}
			oninput={fromFields}
			onblur={settle}
		/>
	</div>

	{#if onstart || oncancel}
		<div class="parasol-timer-actions">
			{#if onstart}
				<Button bind:ref={startEl} size="sm" onclick={() => onstart(seconds)} data-testid="{testid}-start"><ParasolIcon name="lucide:play" />Start</Button>
			{/if}
			{#if oncancel}
				<Button bind:ref={cancelEl} size="sm" variant="outline" onclick={oncancel} data-testid="{testid}-cancel">Cancel</Button>
			{/if}
		</div>
	{/if}
	{#if sound !== undefined}
		<label class="parasol-timer-sound text-label">
			<Switch bind:ref={soundEl} bind:checked={sound} data-testid="{testid}-sound" />
			Play sounds
		</label>
	{/if}
</div>

<style>
	.parasol-timer-dial {
		/* The ring fills: the theme's green, 28/40/50% in a light theme, 36/52/62% in a dark one
		   (the hue tint mix is 14% light and 22% dark). */
		--parasol-timer-ring-1: color-mix(in srgb, var(--parasol-hue-green) calc(var(--parasol-hue-tint-mix, 14%) + 14%), transparent);
		--parasol-timer-ring-2: color-mix(in srgb, var(--parasol-hue-green) calc(var(--parasol-hue-tint-mix, 14%) * 1.5 + 19%), transparent);
		--parasol-timer-ring-3: color-mix(in srgb, var(--parasol-hue-green) calc(var(--parasol-hue-tint-mix, 14%) * 1.5 + 29%), transparent);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.parasol-timer-dial-face {
		width: 168px;
		height: 168px;
		touch-action: none;
		cursor: grab;
		user-select: none;
		-webkit-tap-highlight-color: transparent;
		border-radius: 9999px;
	}
	.parasol-timer-dial-face.dragging {
		cursor: grabbing;
	}
	.parasol-timer-dial-face.readonly {
		touch-action: auto;
		cursor: default;
	}
	.parasol-timer-shell {
		fill: color-mix(in srgb, var(--muted) 65%, transparent);
		stroke: var(--border);
		stroke-width: 2;
	}
	.parasol-timer-face {
		fill: var(--background);
		stroke: color-mix(in srgb, var(--border) 70%, transparent);
		stroke-width: 1;
	}
	.parasol-timer-ring {
		pointer-events: none;
	}
	.parasol-timer-tick {
		stroke: var(--muted-foreground);
		stroke-opacity: 0.5;
		stroke-width: 1.4;
	}
	.parasol-timer-tick.major {
		stroke-opacity: 0.85;
		stroke-width: 2;
	}
	.parasol-timer-hand {
		stroke: var(--foreground);
		stroke-width: 3;
		stroke-linecap: round;
	}
	.parasol-timer-cap {
		fill: var(--foreground);
	}
	.parasol-timer-fields {
		display: flex;
		align-items: baseline;
		gap: var(--parasol-space-1);
	}
	.parasol-timer-dial :global(.parasol-timer-field) {
		width: 4.5ch;
	}
	.parasol-timer-dial :global(.parasol-timer-field[readonly]) {
		border-color: transparent;
	}
	.parasol-timer-colon {
		font-size: var(--parasol-type-heading);
		color: var(--muted-foreground);
	}
	.parasol-timer-actions {
		display: flex;
		gap: var(--parasol-space-2);
	}
	.parasol-timer-sound {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		color: var(--muted-foreground);
	}
</style>
