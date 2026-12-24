/**
 * Shared maths for @parasolui/ui/chart: nice axis steps, number formats, and the mark shapes the chart
 * style calls for (Chart styles 4 · Soft gradient, docs/row-openers-and-charts-plan.md): 2 px lines,
 * bars at 60% of their slot, data-ends rounded 4 px and square at the baseline.
 */
import { getContext, setContext } from 'svelte'
import { cssColor } from '../../css-value.js'

/** How a value reads: a preset or your own function. */
export type ChartFormat = 'number' | 'compact' | 'currency' | 'percent' | 'duration' | ((v: number) => string)

/** One series of a line, area or bar chart. `color` defaults to the series' place in the order. */
export type ChartSeries = { name: string; values: number[]; color?: string }

/** One row of a ChartTooltip: a series' colour key, name and value. */
export type ChartTooltipRow = { name: string; value: string; color?: string }

/** The kit's chart style, in numbers. */
export const STYLE = {
	line: 2,
	barShare: 0.6,
	end: 4,
	gap: 2,
	axisFont: 12,
} as const

/** The CSS colour of series `i` (0-based): `--parasol-chart-1…8`. Never cycled; past 8 is gray. */
export const seriesColor = (i: number, own?: string) => cssColor(own) ?? (i < 8 ? `var(--parasol-chart-${i + 1})` : 'var(--parasol-chart-axis)')

/** A round step near `v`: 1, 2, 2.5 or 5 times a power of ten. */
export function niceStep(v: number): number {
	if (!(v > 0)) return 1
	const p = 10 ** Math.floor(Math.log10(v))
	const m = v / p
	return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p
}

/** The axis top (a round number just above `max`: 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 times a power of ten) and `steps` equal ticks up to it. */
export function ticks(max: number, steps = 4): { top: number; ticks: number[] } {
	const v = max > 0 ? max : 1
	const p = 10 ** Math.floor(Math.log10(v))
	const top = ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= v - 1e-9) ?? 10) * p
	return { top, ticks: Array.from({ length: steps + 1 }, (_, i) => +((top / steps) * i).toPrecision(12)) }
}

/**
 * The largest of `values` for an axis or a bar's full length: values under 1 (rates, 0.02) keep
 * their own scale instead of a floor of 1; no positive value gives 1, so an empty chart still has an axis.
 */
export const axisMax = (values: Iterable<number>): number => {
	let max = 0
	for (const v of values) if (v > max) max = v
	return max > 0 ? max : 1
}

/** A value axis: its bottom (`min`), its top (`max`) and the values its labels sit at. */
export type AxisRange = { min: number; max: number; ticks: number[] }

const round12 = (v: number) => +v.toPrecision(12)

/**
 * The value axis of a line, area or bar chart, on the same round numbers as `ticks` and `axisMax`.
 *
 * - By default it runs from 0 to a round top (`ticks: [0, top / 2, top]`, as the charts always had).
 *   Values below 0 get a round bottom on the same scale and a tick at 0 (`[-bottom, 0, top]`); the
 *   bottom is at least a quarter of the top, so a few small losses still read as bars.
 * - `reference` (a threshold line) always fits, with a tenth of its value to spare above it so its
 *   line and label never sit on the plot's edge.
 * - `zero: false` lets the axis hug the data: two round steps that cover it (`[bottom, middle, top]`),
 *   so a total moving from 2,050 to 2,094 reads as a rise, not a flat line near the top. It still
 *   starts at 0 when a value is 0 or below.
 * - `min` starts the axis at that value (or lower, if a value is below it), with two round steps above.
 */
export function axisRange(values: Iterable<number>, options: { reference?: number; zero?: boolean; min?: number } = {}): AxisRange {
	const { reference, zero = true } = options
	const all = [...values]
	if (reference != null) all.push(reference + Math.abs(reference) * 0.1)
	const hi = all.length ? Math.max(...all) : 0
	const lo = all.length ? Math.min(...all) : 0
	const steps = (start: number) => {
		let step = niceStep(Math.max(hi - start, Math.abs(hi) * 0.01) / 2)
		let min = options.min != null ? start : Math.floor(start / step) * step
		while (min + 2 * step < hi) {
			step = niceStep(step * 1.01)
			if (options.min == null) min = Math.floor(start / step) * step
		}
		return { min: round12(min), max: round12(min + 2 * step), ticks: [round12(min), round12(min + step), round12(min + 2 * step)] }
	}
	if (options.min != null && options.min !== 0) return steps(Math.min(options.min, lo))
	if (!zero && options.min == null && lo > 0) return steps(lo)
	if (lo >= 0) return { min: 0, ...pick(ticks(axisMax(all), 2)) }
	const top = hi > 0 ? ticks(axisMax(all), 1).top : 0
	const bottom = ticks(Math.max(-lo, top / 4), 1).top
	return { min: -bottom, max: top, ticks: top > 0 ? [-bottom, 0, top] : [-bottom, 0] }
}
const pick = (t: { top: number; ticks: number[] }) => ({ max: t.top, ticks: t.ticks })

/** Decimals `v` needs to read exactly (0.025 → 3), up to 6. */
const decimalsOf = (v: number) => {
	for (let d = 0; d < 6; d++) if (Math.abs(+v.toFixed(d) - v) < 1e-9) return d
	return 6
}

/**
 * An axis tick as text: `formatValue`'s short form, with the decimals a tick under 1,000 needs,
 * so a small step (0.025, 0.05%) never rounds to 0 and two ticks never read the same.
 */
export function tickValue(v: number, format: ChartFormat = 'number'): string {
	if (typeof format === 'function' || format === 'duration') return formatValue(v, format, true)
	// A value below 0 reads with a minus sign (−5), not a hyphen.
	if (v < 0) return minus(tickValue(-v, format))
	v = unsigned(v)
	const d = decimalsOf(v)
	if (d === 0 || Math.abs(v) >= 1e3) return formatValue(v, format, true)
	const fixed = v.toLocaleString('en-US', { maximumFractionDigits: d })
	if (format === 'percent') return `${fixed}%`
	if (format === 'currency') return `$${fixed}`
	return fixed
}

const compact = (v: number) => {
	const a = Math.abs(v)
	if (a >= 1e9) return `${+(v / 1e9).toFixed(1)}B`
	if (a >= 1e6) return `${+(v / 1e6).toFixed(1)}M`
	if (a >= 1e3) return `${+(v / 1e3).toFixed(1)}K`
	return String(+v.toFixed(1))
}

/** -0 as 0, so it never reads as "-0". */
const unsigned = (v: number) => (v === 0 ? 0 : v)
/** A minus sign before `text`, unless it reads as zero (−0.004 shown as 0), which has no sign. */
const minus = (text: string) => (/[1-9]/.test(text) ? `−${text}` : text)

/** `v` as text in `format`. `short` makes a long number compact (axis labels). */
export function formatValue(v: number, format: ChartFormat = 'number', short = false): string {
	if (typeof format === 'function') return format(unsigned(v))
	// A value below 0 reads with a minus sign (−5), not a hyphen, as the axis ticks do.
	if (v < 0) return minus(formatValue(-v, format, short))
	v = unsigned(v)
	switch (format) {
		case 'compact':
			return compact(v)
		case 'currency':
			return short || Math.abs(v) >= 1e5 ? `$${compact(v)}` : `$${Math.round(v).toLocaleString('en-US')}`
		case 'percent':
			// Two decimals under 1%, so a rate of 0.02% doesn't read as 0%.
			return `${+v.toFixed(Math.abs(v) < 1 ? 2 : 1)}%`
		case 'duration': {
			const s = Math.round(v)
			return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
		}
		default:
			return short && Math.abs(v) >= 1e4 ? compact(v) : Math.round(v).toLocaleString('en-US')
	}
}

/**
 * `v` in full, for a tooltip over a number `formatValue` shortened or rounded (1.3M, $1.2M, 3.84
 * shown as 4): every digit, up to two decimals. A duration or your own format reads the same.
 */
export function exactValue(v: number, format: ChartFormat = 'number'): string {
	if (typeof format === 'function' || format === 'duration') return formatValue(v, format)
	if (v < 0) return minus(exactValue(-v, format))
	v = unsigned(v)
	const full = (d: number) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: 2 })
	if (format === 'currency') return `$${full(Number.isInteger(v) ? 0 : 2)}`
	if (format === 'percent') return `${full(0)}%`
	return full(0)
}

/** A vertical bar: its data-end (top) rounded, square at the baseline. */
export function barUp(x: number, y: number, w: number, h: number, r: number = STYLE.end): string {
	if (h <= 0.5 || w <= 0) return ''
	r = Math.max(0, Math.min(r, w / 2, h))
	return `M${x},${y + h}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h}Z`
}

/** A vertical bar below the zero line: its data-end (bottom) rounded, square at the zero line `y`. */
export function barDown(x: number, y: number, w: number, h: number, r: number = STYLE.end): string {
	if (h <= 0.5 || w <= 0) return ''
	r = Math.max(0, Math.min(r, w / 2, h))
	return `M${x},${y}V${y + h - r}A${r},${r} 0 0 0 ${x + r},${y + h}H${x + w - r}A${r},${r} 0 0 0 ${x + w},${y + h - r}V${y}Z`
}

/** A horizontal bar: its data-end (right) rounded, square at the start. */
export function barRight(x: number, y: number, w: number, h: number, r: number = STYLE.end): string {
	if (w <= 0.5 || h <= 0) return ''
	r = Math.max(0, Math.min(r, h / 2, w))
	return `M${x},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x}Z`
}

/** A polyline through points, as a path. */
export const linePath = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('')

/** True when the person asked for less motion. */
export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A chart's numbers as rows, for a ChartCard's Table view: a header row, then one row per label. */
export type ChartTable = { head: string[]; rows: string[][] }

/**
 * What a ChartCard shares with the chart inside it. The chart writes the focused mark's value and
 * name (the Metric and sub line follow them) and its numbers as a table (the Table view); the card
 * writes which series its Legend has hidden (the chart leaves them out and rescales). On its own a
 * chart has nobody to tell.
 */
export class ChartFocus {
	value = $state<number | null>(null)
	label = $state<string | null>(null)
	/** Names of the series the Legend has hidden. */
	hidden = $state<string[]>([])
	table = $state<ChartTable | null>(null)
	set(value: number | null, label: string | null = null) {
		this.value = value
		this.label = label
	}
	/** Hides or shows the series `name`. The last series still shown stays: a chart is never empty. */
	toggle(name: string, all: string[]) {
		if (this.hidden.includes(name)) this.hidden = this.hidden.filter((h) => h !== name)
		else if (all.some((a) => a !== name && !this.hidden.includes(a))) this.hidden = [...this.hidden, name]
	}
}

/** A series a chart draws: its colour fixed by its place in the full list, so hiding one never recolours the rest. */
export type ShownSeries = ChartSeries & { color: string; index: number }

/** The series a chart draws: all of them less those a ChartCard's Legend hid, each with its colour (`colorOf`, default its place in the order). */
export function shownSeries(series: ChartSeries[], focus: ChartFocus | undefined, colorOf = (i: number) => seriesColor(i, series[i].color)): ShownSeries[] {
	const out = series.map((s, index) => ({ ...s, color: colorOf(index), index }))
	const hidden = focus?.hidden ?? []
	const left = out.filter((s) => !hidden.includes(s.name))
	return left.length ? left : out
}

/** Gives the chart's numbers to its ChartCard for the Table view while the chart is mounted. Call it in the chart's script. */
export function shareTable(focus: ChartFocus | undefined, table: () => ChartTable) {
	$effect(() => {
		if (!focus) return
		focus.table = table()
		return () => {
			focus.table = null
		}
	})
}

/** A parts-of-a-whole table: a row per part with its value and share. */
export function partsTable(parts: { name: string; value: number }[], format: ChartFormat): ChartTable {
	const total = parts.reduce((t, p) => t + p.value, 0)
	return { head: ['Name', 'Value', 'Share'], rows: parts.map((p) => [p.name, formatValue(p.value, format), `${total ? Math.round((p.value / total) * 100) : 0}%`]) }
}

/**
 * A labels × series table: a row per label (its full title when there is one), a column per
 * series, and a last column of each row's sum when `total` names it ("Net").
 */
export function seriesTable(first: string, labels: string[], series: ChartSeries[], format: ChartFormat, titles?: string[], total?: string): ChartTable {
	const sum = (i: number) => series.reduce((t, s) => t + (s.values[i] ?? 0), 0)
	return {
		head: [first, ...series.map((s) => s.name), ...(total ? [total] : [])],
		rows: labels.map((l, i) => [titles?.[i] ?? l, ...series.map((s) => formatValue(s.values[i] ?? 0, format)), ...(total ? [formatValue(sum(i), format)] : [])]),
	}
}

/** What a screen reader hears for a focused mark: its title, then each row's name and value. */
export const markText = (title: string, rows: ChartTooltipRow[]) => [title, ...rows.map((r) => `${r.name} ${r.value}`)].join(', ')
const KEY = Symbol('parasol-chart-focus')
/**
 * Gives the charts inside a component a ChartFocus to report to: a frame of your own in place of
 * ChartCard reads the focused mark, the Legend's hidden series and the chart's table from it. Call
 * it in the frame's script; give it no focus and the chart reports to nobody.
 */
export const provideChartFocus = (f: ChartFocus) => setContext(KEY, f)
export const chartFocus = () => getContext<ChartFocus | undefined>(KEY)

/** Unique ids for gradients in one document. */
let n = 0
export const chartId = () => `parasol-chart-${++n}`

/** One tile of a KpiRow. */
export type KpiItem = {
	label: string
	value: number
	format?: ChartFormat
	/** Change in percent. */
	delta?: number
	better?: 'up' | 'down'
	/** A trend for the sparkline. */
	values?: number[]
	color?: string
	/** Makes the tile a link (to the list behind the count). */
	href?: string
	/** The tile for what's shown now: drawn selected (`aria-current` on a link, `aria-pressed` on a button). */
	current?: boolean
	/** A line under the number saying what it's measured against ("vs. previous 30 days"). One line; it truncates. */
	sub?: string
	/** A short explanation behind an info button at the end of the label row, shown as a tooltip ("Opens are approximate: some mail apps load images for privacy."). */
	tip?: string
}

/** One row of a BarList. */
export type BarListItem = { name: string; value: number; href?: string; color?: string }


/** One part of a whole: a DonutChart slice or a ShareBar segment. */
export type ChartPart = { name: string; value: number; color?: string }

/** One point of a ScatterChart. */
export type ChartPoint = { x: number; y: number; label?: string; size?: number }

/** A ring sector from angle a0 to a1 (radians, 0 at the top, clockwise). */
export function arc(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
	const p = (r: number, a: number) => `${(cx + r * Math.sin(a)).toFixed(2)},${(cy - r * Math.cos(a)).toFixed(2)}`
	const large = a1 - a0 > Math.PI ? 1 : 0
	return `M${p(r1, a0)}A${r1},${r1} 0 ${large} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0},${r0} 0 ${large} 0 ${p(r0, a0)}Z`
}
