<!--
  A time or a duration in seconds (a caption's in and out, a clip's length, a timer): press and
  drag anywhere on it left or right to scrub (Shift for round values, Cmd/Ctrl for a quarter of
  the speed; double-click for `reset`), or click it to type. A click that doesn't drag selects the
  text for typing; while typing, a drag selects text as in any field. Typed text is read leniently
  ("15.8", "1:02.5", "01:02:03.25", "90s", "1m30s", "1h 5m"); Enter or leaving the field keeps it,
  text that can't be read goes back, Escape drops it. Up and Down step (Shift for ten steps,
  Cmd/Ctrl for `fine` steps). It sits beside a NumberField at the same height and edge.
  Search words: timecode, timestamp, duration input, time input, scrub time.

    <TimeField bind:value={cue.start} label="Start" />
    <TimeField bind:value={length} format="duration" step={1} decimals={0} label="Length" />

  `look="quiet"`: reads as plain text (no edge) until the pointer is over it or it has focus, for
  times shown in a list.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import type { Attachment } from 'svelte/attachments'
	import { clamp, fine as fineHeld, fineStep, onStep, scrub } from '../../scrub.js'
	import { cn } from '../../utils.js'
	import { formatSeconds, parseSeconds, spokenSeconds, type SecondsFormat } from './time.js'

	let {
		value = $bindable(0),
		label,
		format = 'clock',
		decimals = 1,
		hours = false,
		min = 0,
		max = Infinity,
		step = 0.1,
		fine,
		perPx,
		reset,
		look = 'field',
		disabled = false,
		class: className,
		onchange,
	}: {
		/** Seconds. */
		value: number
		/** The accessible name. */
		label: string
		/** `clock` "01:02.5" / "1:02:03.5", or `duration` "1h 2m 3.5s". */
		format?: SecondsFormat
		/** Digits after the seconds' point, 0 to 3. Typed values are rounded to them. */
		decimals?: number
		/** Clock only: always show hours, not only from an hour up. */
		hours?: boolean
		/** The least value, in seconds. Default: 0. */
		min?: number
		/** The most value, in seconds. Default: no limit. */
		max?: number
		/** Seconds per Up / Down press and per drag step. */
		step?: number
		/** The step with Cmd/Ctrl held (default: a tenth of `step`, no finer than `decimals` show). */
		fine?: number
		/** Seconds one pixel of drag moves (default: `step`, or the range over 300 pixels). */
		perPx?: number
		/** The value a double-click sets. */
		reset?: number
		/** `quiet` has no edge until the pointer is over it or it has focus. */
		look?: 'field' | 'quiet'
		/** Turns the field off: no typing, stepping or scrubbing. */
		disabled?: boolean
		/** Classes added to the field's outer element. */
		class?: string
		/** Called with each new value, typed, stepped or dragged. */
		onchange?: (value: number) => void
	} = $props()

	let input = $state<HTMLInputElement>()
	let draft = $state<string | null>(null)
	let focused = $state(false)

	const opts = $derived({ format, decimals, hours })
	const shown = $derived(formatSeconds(value, opts))
	/** The smallest change the text can show. */
	const grain = $derived(10 ** -Math.min(3, Math.max(0, Math.round(decimals))))
	const fineBy = $derived(fine ?? (step > 1 ? fineStep(step) : Math.max(grain, onStep(step / 10, grain))))

	const set = (n: number) => {
		if (n === value) return
		value = n
		onchange?.(n)
	}
	const fit = (n: number, by: number) => clamp(onStep(n, by), min, max)

	// Room for the longest text it shows, so a column of them lines up and scrubbing doesn't jiggle.
	const width = $derived.by(() => {
		const ends = [min, max].filter(Number.isFinite).map((n) => formatSeconds(n, opts).length)
		const chars = Math.max(format === 'clock' ? 0 : 4, shown.length, draft?.length ?? 0, ...ends)
		return `calc(${chars}ch + 1.125rem)`
	})

	function commit() {
		if (draft === null) return
		const n = parseSeconds(draft)
		if (n !== null) set(fit(n, grain))
		draft = null
	}

	function keys(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (e.key === 'Enter') {
			commit()
			tick().then(() => input?.select())
		} else if (e.key === 'Escape' && draft !== null) {
			e.preventDefault()
			e.stopPropagation()
			draft = null
			tick().then(() => input?.select())
		} else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			e.preventDefault()
			const from = (draft === null ? null : parseSeconds(draft)) ?? value
			const by = fineHeld(e) ? fineBy : step
			set(fit(from + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1) * by, Math.min(by, grain)))
			draft = null
		}
	}

	/**
	 * A click that wasn't a drag (scrub swallows those) starts typing, with the text selected. The
	 * click starts typing, so scrub is off by the double-click's second press: a double-click that
	 * began with that click goes back to `reset` here instead.
	 */
	const clickToType: Attachment<HTMLElement> = (node) => {
		let startedAt = 0
		const click = () => {
			if (disabled || !input || document.activeElement === input) return
			input.focus()
			input.select()
			startedAt = performance.now()
		}
		const dblclick = (e: MouseEvent) => {
			if (disabled || reset === undefined || performance.now() - startedAt > 600) return
			e.preventDefault()
			draft = null
			set(reset)
			tick().then(() => input?.select())
		}
		node.addEventListener('click', click)
		node.addEventListener('dblclick', dblclick)
		return () => {
			node.removeEventListener('click', click)
			node.removeEventListener('dblclick', dblclick)
		}
	}
</script>

<label
	class={cn(
		'parasol-time-field flex h-8 min-w-0 shrink-0 items-center rounded-lg border bg-(--color-parasol-field-bg) px-2 text-body tabular-nums transition-colors focus-within:border-input-focus focus-within:ring-(length:--parasol-focus-ring-field-width) focus-within:ring-input-ring',
		look === 'quiet' ? 'border-transparent hover:border-input' : 'border-input hover:border-input-hover',
		disabled && 'opacity-50',
		className
	)}
	data-look={look}
	style:width
	{@attach clickToType}
	{@attach scrub({ get: () => value, set: (v) => ((draft = null), set(v)), min, max, step, fine: fineBy, perPx, reset, disabled: disabled || focused })}
>
	<!-- focus-ok: the field around it shows focus (focus-within border and halo) -->
	<input
		bind:this={input}
		class={cn('w-full min-w-0 bg-transparent text-start outline-none', !focused && !disabled && 'cursor-[inherit]')}
		inputmode="decimal"
		autocomplete="off"
		spellcheck="false"
		role="spinbutton"
		aria-label={label}
		aria-valuenow={value}
		aria-valuemin={Number.isFinite(min) ? min : undefined}
		aria-valuemax={Number.isFinite(max) ? max : undefined}
		aria-valuetext={spokenSeconds(value, decimals)}
		{disabled}
		value={draft ?? shown}
		oninput={(e) => (draft = e.currentTarget.value)}
		onfocus={() => (focused = true)}
		onblur={() => {
			focused = false
			commit()
		}}
		onkeydown={keys}
	/>
</label>
