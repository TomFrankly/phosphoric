<!--
  A number field for a settings row: type
  a value, or use Up and Down (Shift for ten steps). Drag its unit left and right to change it as
  in design apps (Shift for round values, Cmd/Ctrl for a quarter of the speed), or double-click the
  unit to go back to `reset`. The value sits at the start, so values in a column of rows line up
  whatever their units. A typed value out of range is clamped when you leave the field; Escape
  drops what was typed. Out of editing the value reads through `format`, digits grouped by
  default (4,000); while it has focus it's the plain number, and a typed "4,000" reads as 4000.
  Search words: spin box, scrub, drag number, numeric input.

  With a `placeholder` the field can be empty: `value` null shows the placeholder (the value used
  when none is set, say), and clearing the text sets `value` to null and calls `onclear`. Without
  one, clearing the text puts the value back, as before. (The value's type follows what's bound:
  `number`, or `number | null` for a field that can be empty.)

    <NumberField bind:value={perHour} placeholder="1,000" min={1} label="Requests per hour" />

    <SettingRow label="Spawn delay"><NumberField bind:value min={0} max={10} step={0.1} unit="s" label="Spawn delay" reset={1} /></SettingRow>
-->
<script lang="ts" module>
	/** Digits grouped as the kit's charts write them: 4,000; 12,480.5. */
	const grouped = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 10 })
</script>

<script lang="ts" generics="V extends number | null = number">
	import { clamp, fine as fineHeld, fineStep, onStep, scrub } from '../../scrub.js'
	import { cn } from '../../utils.js'

	let {
		value = $bindable(0 as V),
		min = -Infinity,
		max = Infinity,
		step = 1,
		unit = '',
		label,
		disabled = false,
		reset,
		log = false,
		format = grouped,
		class: className,
		onchange,
		placeholder,
		onclear,
	}: {
		/** The number, or null for none (shows `placeholder`). Bindable. */
		value: V
		/** The lowest value. Default: no limit. */
		min?: number
		/** The highest value. Default: no limit. */
		max?: number
		/** How much Up and Down change the value (Shift for ten steps); values round to it. Default: 1. */
		step?: number
		/** Shown after the value, and the handle to drag it by. */
		unit?: string
		/** The accessible name. */
		label: string
		/** Dims the field and stops it changing. */
		disabled?: boolean
		/** The value a double-click on the unit sets. */
		reset?: number
		/** Dragging the unit moves the value by ratio, not by amount (a log-scale setting; needs `min` above 0). */
		log?: boolean
		/** How the value reads while the field isn't being edited. Default: digits grouped (4,000); `String` for none (a year). */
		format?: (value: number) => string
		/** Classes added to the field. */
		class?: string
		/** Called with each new value, typed, stepped or dragged. */
		onchange?: (value: number) => void
		/** Shown while the field is empty; with it, clearing the text sets `value` to null. */
		placeholder?: string
		/** Called when clearing the text sets `value` to null (only with `placeholder`). */
		onclear?: () => void
	} = $props()

	let draft = $state<string | null>(null)
	let editing = $state(false)

	const set = (n: number) => {
		if (n === value) return
		value = n as V
		onchange?.(n)
	}
	const fit = (n: number, by = step) => clamp(onStep(n, by), min, max)
	/** Where the keys and the drag start from while the field is empty. */
	const base = $derived(value ?? clamp(0, min, max))

	// Room for the longest value (sign, whole digits and their separators, point and decimals) and the unit.
	const width = $derived.by(() => {
		const decimals = (String(step).split('.')[1] ?? '').length
		const ends = [min, max].filter(Number.isFinite)
		const digits = Math.max(3, ...ends.map((n) => String(Math.trunc(Math.abs(n))).length))
		const chars = digits + Math.floor((digits - 1) / 3) + (decimals ? decimals + 1 : 0) + (min < 0 ? 1 : 0)
		return `calc(${chars}ch + ${unit.length}ch + 1.5rem)`
	})

	const stepped = $derived(value === null ? null : onStep(value, step))
	const shown = $derived(stepped === null ? '' : format(stepped))

	function commit() {
		if (draft === null) return
		const n = Number.parseFloat(draft.replace(/,/g, ''))
		if (Number.isFinite(n)) set(fit(n))
		else if (placeholder !== undefined && !draft.trim() && value !== null) {
			value = null as V
			onclear?.()
		}
		draft = null
	}

	function keys(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (e.key === 'Enter') {
			commit()
		} else if (e.key === 'Escape' && draft !== null) {
			e.preventDefault()
			e.stopPropagation()
			draft = null
		} else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			e.preventDefault()
			const by = fineHeld(e) ? fineStep(step) : step
			set(fit(base + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1) * by, by))
			draft = null
		}
	}
</script>

<label
	class={cn(
		'parasol-number-field border-input hover:border-input-hover focus-within:border-input-focus focus-within:ring-input-ring flex h-8 min-w-0 shrink-0 items-center rounded-lg border bg-(--color-parasol-field-bg) ps-2 text-body tabular-nums transition-colors focus-within:ring-(length:--parasol-focus-ring-field-width)',
		!unit && 'pe-2',
		disabled && 'opacity-50',
		className
	)}
	style:width
>
	<!-- focus-ok: the field around it shows focus (focus-within border and halo) -->
	<input
		class="w-full min-w-0 bg-transparent text-start outline-none placeholder:text-subtle-foreground"
		inputmode="decimal"
		role="spinbutton"
		aria-label={label}
		aria-valuenow={value ?? undefined}
		aria-valuemin={Number.isFinite(min) ? min : undefined}
		aria-valuemax={Number.isFinite(max) ? max : undefined}
		aria-valuetext={stepped === null ? undefined : unit ? `${shown} ${unit}` : shown === String(stepped) ? undefined : shown}
		{disabled}
		{placeholder}
		value={draft ?? (editing ? (stepped === null ? '' : String(stepped)) : shown)}
		oninput={(e) => (draft = e.currentTarget.value)}
		onfocus={() => (editing = true)}
		onblur={() => {
			commit()
			editing = false
		}}
		onkeydown={keys}
	/>
	{#if unit}
		<span
			class="text-muted-foreground flex shrink-0 items-center self-stretch ps-1 pe-2 text-label select-none"
			aria-hidden="true"
			{@attach scrub({ get: () => base, set: (v) => ((draft = null), set(v)), min, max, step, log, reset, disabled })}>{unit}</span
		>
	{/if}
</label>
