<!--
  A monitor: a live, read-only value with a sparkline of its last few seconds, made to sit
  in a SettingRow beside the settings that change it ("Speed" under Run speed). It samples `value`
  every frame while it is on screen, so pass a value that changes (a $state the game writes). The
  line fits the values it has seen unless `min` and `max` are given. A screen reader hears the
  value when it reads the row, not every change. Search words: readout, live value, sparkline,
  graph, watch, gauge.

    <SettingRow label="Speed"><Monitor value={player.speed} unit="px/s" /></SettingRow>
-->
<script lang="ts">
	import { cn } from '../../utils.js'

	let {
		value,
		label,
		unit = '',
		digits = 1,
		seconds = 3,
		min,
		max,
		class: className,
	}: {
		/** The live value, sampled every frame while it is on screen. */
		value: number
		/** The accessible name, for a monitor outside a SettingRow (the row already names it). */
		label?: string
		/** Shown after the value ("px/s"). */
		unit?: string
		/** Decimal places shown. */
		digits?: number
		/** How much history the line shows. */
		seconds?: number
		/** The line's floor and ceiling; it fits what it has seen when not given. */
		min?: number
		/** The line's ceiling; it fits what it has seen when not given. */
		max?: number
		/** Classes added to the root element. */
		class?: string
	} = $props()

	const W = 100
	const H = 24
	let samples: { at: number; v: number }[] = []
	let line = $state('')
	let node = $state<HTMLElement | null>(null)

	// Read through a getter so the frame loop sees the latest value without restarting.
	const current = () => value

	$effect(() => {
		if (!node) return
		let frame = 0
		let visible = true
		const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => (visible = e.isIntersecting))
		io?.observe(node)
		const tick = (now: number): void => {
			frame = requestAnimationFrame(tick)
			if (!visible || document.hidden) return
			const v = current()
			if (Number.isFinite(v)) samples.push({ at: now, v })
			const from = now - seconds * 1000
			while (samples.length && samples[0].at < from) samples.shift()
			if (samples.length < 2) {
				line = ''
				return
			}
			let lo = min ?? Infinity
			let hi = max ?? -Infinity
			if (min === undefined || max === undefined)
				for (const s of samples) {
					if (min === undefined) lo = Math.min(lo, s.v)
					if (max === undefined) hi = Math.max(hi, s.v)
				}
			const span = hi - lo || 1
			const mid = hi === lo ? 0.5 : 0
			line = samples
				.map((s) => {
					const x = ((s.at - from) / (seconds * 1000)) * W
					const y = H - (mid || (Math.min(hi, Math.max(lo, s.v)) - lo) / span) * H
					return `${x.toFixed(1)},${y.toFixed(1)}`
				})
				.join(' ')
		}
		frame = requestAnimationFrame(tick)
		return () => {
			cancelAnimationFrame(frame)
			io?.disconnect()
		}
	})

	const text = $derived(Number.isFinite(value) ? value.toFixed(digits) : '–')
</script>

<span bind:this={node} class={cn('parasol-monitor flex items-center gap-2', className)} role={label ? 'group' : undefined} aria-label={label}>
	<svg class="parasol-monitor-line" viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
		{#if line}<polyline points={line} />{/if}
	</svg>
	<!-- Not a live region: it changes every frame. -->
	<output class="parasol-monitor-value text-body tabular-nums" aria-live="off">{text}{#if unit}<span class="parasol-monitor-unit text-muted-foreground text-label">{unit}</span>{/if}</output>
</span>

<style>
	.parasol-monitor-line {
		width: calc(var(--parasol-control-h-md) * 3);
		height: var(--parasol-space-6);
		border-bottom: 1px solid var(--border);
		overflow: visible;
		polyline {
			fill: none;
			stroke: var(--primary-text);
			stroke-width: 1.5;
			vector-effect: non-scaling-stroke;
			stroke-linejoin: round;
		}
	}
	.parasol-monitor-unit {
		margin-inline-start: var(--parasol-space-1);
	}
	.parasol-monitor-value {
		min-width: 6ch;
		text-align: end;
		white-space: nowrap;
	}
</style>
