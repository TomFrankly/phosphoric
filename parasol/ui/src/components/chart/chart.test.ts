// @parasolui/ui/chart: the axis and number maths, and each chart drawn with its accessible name, its
// tooltip on ← →, and (inside a ChartCard) the headline following the focused mark.
// The jest-dom matchers' types (the setup file loads them at run time).
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte'
import {
	AreaChart,
	BarChart,
	BarList,
	ChartTooltip,
	Delta,
	DonutChart,
	formatChartValue,
	Heatmap,
	KpiRow,
	Legend,
	LineChart,
	Metric,
	RadarChart,
	ScatterChart,
	seriesColor,
	ShareBar,
	Sparkline,
	ticks,
	ChartFocus,
} from './index'
import ChartCardHarness from './chart-card.test.svelte'
import ChartCardSeries from './chart-card-series.test.svelte'
import { axisMax, axisRange, barDown, exactValue, formatValue, tickValue } from './chart-scale.svelte.js'
import { shellTipOf } from '../../desktop/shellTooltip.svelte'

afterEach(cleanup)

// jsdom has no layout: give every element a width so the charts draw.
beforeAll(() => {
	Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 480 })
})

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']

describe('chart maths', () => {
	it('rounds the axis top to a nice step', () => {
		expect(ticks(87, 2)).toEqual({ top: 100, ticks: [0, 50, 100] })
		expect(ticks(1240, 4).top).toBe(1500)
		expect(ticks(0, 2).top).toBeGreaterThan(0)
	})
	it('formats values in each preset', () => {
		expect(formatChartValue(7462, 'currency')).toBe('$7,462')
		expect(formatChartValue(32956, 'compact')).toBe('33K')
		expect(formatChartValue(12.345, 'percent')).toBe('12.3%')
		expect(formatChartValue(119.6, 'duration')).toBe('2m 00s')
		expect(formatChartValue(48200, 'number', true)).toBe('48.2K')
		expect(formatChartValue(3, (v) => `${v} pts`)).toBe('3 pts')
	})
	it('a percent under 1% keeps two decimals', () => {
		expect(formatChartValue(0.02, 'percent')).toBe('0.02%')
		expect(formatChartValue(0, 'percent')).toBe('0%')
		expect(formatChartValue(1.25, 'percent')).toBe('1.3%')
	})
	it('values under 1 get an axis of their own, not 0 to 1', () => {
		expect(axisMax([0.012, 0.03, 0.02])).toBe(0.03)
		expect(axisMax([])).toBe(1)
		expect(axisMax([0, -2])).toBe(1)
		expect(ticks(axisMax([0.012, 0.03]), 2)).toEqual({ top: 0.03, ticks: [0, 0.015, 0.03] })
	})
	it('axis ticks keep the decimals a small step needs', () => {
		expect([0, 0.015, 0.03].map((t) => tickValue(t, 'percent'))).toEqual(['0%', '0.015%', '0.03%'])
		expect([0, 0.25, 0.5].map((t) => tickValue(t))).toEqual(['0', '0.25', '0.5'])
		expect(tickValue(2.5, 'currency')).toBe('$2.5')
		expect(tickValue(48200)).toBe('48.2K')
		expect(tickValue(50, 'percent')).toBe('50%')
		expect(tickValue(3, (v) => `${v} pts`)).toBe('3 pts')
	})
	it('colors series in order and never cycles', () => {
		expect(seriesColor(0)).toBe('var(--parasol-chart-1)')
		expect(seriesColor(7)).toBe('var(--parasol-chart-8)')
		expect(seriesColor(8)).toBe('var(--parasol-chart-axis)')
		expect(seriesColor(2, 'red')).toBe('red')
	})
	it('ChartFocus holds a value and its name', () => {
		const f = new ChartFocus()
		f.set(4, 'Tue')
		expect([f.value, f.label]).toEqual([4, 'Tue'])
	})
})

describe('small parts', () => {
	it('Delta says its sign in words and colors by which way is better', () => {
		render(Delta, { value: -3.2, better: 'down' })
		const d = screen.getByLabelText('−3.2% vs previous period')
		expect(d).toHaveAttribute('data-good', 'true')
	})
	it('Metric formats its value', () => {
		render(Metric, { value: 1200, format: 'currency' })
		expect(document.querySelector('.parasol-metric')).toBeInTheDocument()
	})
	it('Delta draws an arrow for its direction, and none for no change', () => {
		render(Delta, { value: 5.2 })
		const up = screen.getByLabelText('+5.2% vs previous period')
		expect(up).toHaveTextContent('5.2%')
		expect(up.textContent).not.toContain('+')
		expect(up.querySelector('.parasol-delta-arrow')).not.toBeNull()
		cleanup()
		render(Delta, { value: 0 })
		expect(screen.getByLabelText('0% vs previous period').querySelector('.parasol-delta-arrow')).toBeNull()
	})
	it('writes a value below 0 with the minus sign the axis uses, not a hyphen', () => {
		expect(formatValue(-1200, 'currency')).toBe('−$1,200')
		expect(formatValue(-2)).toBe('−2')
		expect(formatValue(-0.5, 'percent')).toBe('−0.5%')
		expect(exactValue(-1284000, 'compact')).toBe('−1,284,000')
		expect(formatValue(-2)).toBe(tickValue(-2))
	})
	it('exactValue spells out what a format shortened', () => {
		expect(exactValue(1284000, 'compact')).toBe('1,284,000')
		expect(exactValue(1234567, 'currency')).toBe('$1,234,567')
		expect(exactValue(7461.5, 'currency')).toBe('$7,461.50')
		expect(exactValue(3.846, 'percent')).toBe('3.85%')
		expect(exactValue(192, 'duration')).toBe('3m 12s')
	})
	it('Metric shows the exact value as a tooltip only when its text is shortened', () => {
		render(Metric, { value: 1284000, format: 'compact' })
		expect(shellTipOf(document.querySelector('.parasol-metric')!)?.text).toBe('1,284,000')
		cleanup()
		render(Metric, { value: 7462, format: 'currency' })
		expect(shellTipOf(document.querySelector('.parasol-metric')!)).toBeUndefined()
	})
	it('Legend lists every series', () => {
		render(Legend, { items: [{ name: 'This period' }, { name: 'Previous' }] })
		expect(screen.getByRole('list', { name: 'Legend' }).children).toHaveLength(2)
	})
	it('ChartTooltip shows a row per series', () => {
		render(ChartTooltip, { x: 10, y: 10, width: 300, title: 'Tue', rows: [{ name: 'Visitors', value: '1,204' }] })
		expect(screen.getByText('Tue')).toBeInTheDocument()
		expect(screen.getByText('1,204')).toBeInTheDocument()
	})
	it('Sparkline is hidden from screen readers unless it has a label', () => {
		render(Sparkline, { values: [1, 3, 2, 5], label: 'Rising' })
		expect(screen.getByRole('img', { name: 'Rising' })).toBeInTheDocument()
	})
	it('KpiRow shows each tile', () => {
		render(KpiRow, { items: [{ label: 'Visitors', value: 10, delta: 2, values: [1, 2] }, { label: 'Revenue', value: 5, format: 'currency' }] })
		expect(screen.getByRole('list', { name: 'Key numbers' }).children).toHaveLength(2)
		expect(screen.getByText('Revenue')).toBeInTheDocument()
	})
	it('KpiRow tiles are links with an href, buttons with onselect, and mark the current one', async () => {
		const picked: string[] = []
		render(KpiRow, { items: [{ label: 'Broken', value: 3, href: '#broken', current: true }, { label: 'OK', value: 9 }], onselect: (it: { label: string }) => picked.push(it.label) })
		const link = screen.getByRole('link', { name: /Broken/ })
		expect(link).toHaveAttribute('href', '#broken')
		expect(link).toHaveAttribute('aria-current', 'page')
		await fireEvent.click(screen.getByRole('button', { name: /OK/ }))
		expect(picked).toEqual(['OK'])
	})
	it('KpiRow tiles stay plain without href or onselect', () => {
		render(KpiRow, { items: [{ label: 'Visitors', value: 10 }] })
		expect(screen.queryByRole('link')).toBeNull()
		expect(screen.queryByRole('button')).toBeNull()
	})
	it('BarList rows are links when they have an href', () => {
		render(BarList, { items: [{ name: '/pricing', value: 40, href: '#p' }, { name: '/docs', value: 20 }] })
		expect(screen.getByRole('link', { name: /pricing/ })).toHaveAttribute('href', '#p')
		expect(screen.getByText('/docs')).toBeInTheDocument()
	})
	it('ShareBar names each share', () => {
		render(ShareBar, { parts: [{ name: 'Pro', value: 1 }, { name: 'Free', value: 3 }] })
		expect(screen.getByRole('img', { name: 'Pro 25%, Free 75%' })).toBeInTheDocument()
	})
})

describe('charts', () => {
	const step = (img: HTMLElement) => fireEvent.keyDown(img, { key: 'ArrowRight' })

	it('LineChart steps through labels with the arrow keys', async () => {
		render(LineChart, { labels: days, series: [{ name: 'Visitors', values: [1, 4, 2, 6, 5] }] })
		const img = screen.getByRole('img', { name: /Line chart: Visitors, Mon to Fri/ })
		await step(img)
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('Mon')
		await step(img)
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('Tue')
	})
	it('LineChart labels a small rate’s axis by its own top, not 0 to 1', () => {
		render(LineChart, { labels: days, series: [{ name: 'Rate', values: [0.01, 0.02, 0.03, 0.02, 0.01] }], format: 'percent' })
		const tickTexts = [...document.querySelectorAll('.parasol-chart-tick')].map((t) => t.textContent)
		expect(tickTexts).toContain('0.03%')
		expect(tickTexts).not.toContain('1%')
	})
	it('AreaChart totals the stack in its tooltip', async () => {
		render(AreaChart, { labels: days, series: [{ name: 'A', values: [1, 1, 1, 1, 1] }, { name: 'B', values: [2, 2, 2, 2, 2] }] })
		await step(screen.getByRole('img', { name: /Stacked area chart/ }))
		expect(screen.getByText('Total').nextElementSibling).toHaveTextContent('3')
	})
	it('BarChart draws a column per label and dims the others', async () => {
		render(BarChart, { labels: days, series: [{ name: 'Sign-ups', values: [3, 5, 2, 8, 4] }] })
		const img = screen.getByRole('img', { name: /Bar chart/ })
		expect(img.querySelectorAll('.parasol-chart-mark')).toHaveLength(5)
		await step(img)
		expect(img).toHaveClass('parasol-chart-dim')
	})
	it('DonutChart shows the total, then the stepped slice', async () => {
		render(DonutChart, { parts: [{ name: 'Desktop', value: 60 }, { name: 'Mobile', value: 40 }] })
		const img = screen.getByRole('img', { name: /Donut chart/ })
		expect(img).toHaveTextContent('100')
		await step(img)
		expect(img).toHaveTextContent('60%')
	})
	it('Heatmap steps cells with the arrow keys', async () => {
		render(Heatmap, { rows: ['Mon', 'Tue'], columns: ['9', '10'], values: [[1, 2], [3, 4]] })
		const img = screen.getByRole('img', { name: /Heatmap of 2 rows by 2 columns/ })
		await step(img)
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('Mon · 9')
	})
	it('ScatterChart shows a point with both values', async () => {
		render(ScatterChart, { xLabel: 'Sessions', yLabel: 'Conversion', series: [{ name: 'Pages', points: [{ x: 10, y: 2, label: '/home' }] }] })
		await step(screen.getByRole('img', { name: /Scatter chart of Conversion against Sessions/ }))
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('/home')
	})
	it('RadarChart shows every series on the stepped spoke', async () => {
		render(RadarChart, { axes: ['HP', 'Attack', 'Speed'], series: [{ name: 'Sparky', values: [35, 55, 90] }] })
		await step(screen.getByRole('img', { name: /Radar chart of HP, Attack, Speed/ }))
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('35')
	})
	it('ChartCard’s headline follows the focused mark', async () => {
		// ChartCard wraps a LineChart in the fixture.
		render(ChartCardHarness)
		expect(screen.getByRole('region', { name: 'Visitors' })).toHaveTextContent('Nov 1 – Nov 5')
		await step(screen.getByRole('img', { name: /Line chart/ }))
		expect(screen.getByRole('region', { name: 'Visitors' })).toHaveTextContent('Mon')
	})
})

describe('ChartCard legend and table', () => {
	// The axis top is the only number the plot prints above 0.
	const top = () => Math.max(...[...document.querySelectorAll('svg[role="img"] .parasol-chart-tick')].map((t) => Number(t.textContent)).filter((v) => !Number.isNaN(v)))

	it.each(['line', 'bar', 'area'] as const)('a %s chart drops a series hidden from the Legend and rescales', async (kind) => {
		render(ChartCardSeries, { kind })
		const big = screen.getByRole('button', { name: 'Big' })
		expect(big).toHaveAttribute('aria-pressed', 'true')
		expect(top()).toBeGreaterThanOrEqual(300)
		await fireEvent.click(big)
		expect(big).toHaveAttribute('aria-pressed', 'false')
		expect(top()).toBeLessThan(10)
		expect(screen.getByRole('img').getAttribute('aria-label')).not.toContain('Big')
		await fireEvent.click(big)
		expect(top()).toBeGreaterThanOrEqual(300)
	})
	it('keeps the last series shown', async () => {
		render(ChartCardSeries)
		await fireEvent.click(screen.getByRole('button', { name: 'Big' }))
		await fireEvent.click(screen.getByRole('button', { name: 'Small' }))
		expect(screen.getByRole('button', { name: 'Small' })).toHaveAttribute('aria-pressed', 'true')
	})
	it('the legend keys are one Tab stop', () => {
		render(ChartCardSeries)
		const keys = within(screen.getByRole('toolbar', { name: 'Legend' })).getAllByRole('button')
		expect(keys.map((k) => k.tabIndex)).toEqual([0, -1])
	})
	it('Show as table swaps the chart for its numbers, and back', async () => {
		render(ChartCardSeries)
		const card = screen.getByRole('region', { name: 'Visits' })
		const button = screen.getByRole('button', { name: 'Show as table' })
		expect(within(card).queryByRole('table')).toBeNull()
		await fireEvent.click(button)
		expect(button).toHaveAttribute('aria-pressed', 'true')
		const table = within(card).getByRole('table')
		expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Label', 'Small', 'Big'])
		expect(within(table).getByRole('row', { name: /Tue/ })).toHaveTextContent('Tue2200')
		expect(card.querySelector('.parasol-chart-card-body')).toHaveAttribute('hidden')
		// A hidden series leaves the table too.
		await fireEvent.click(screen.getByRole('button', { name: 'Small' }))
		expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Label', 'Big'])
		await fireEvent.click(button)
		expect(within(card).queryByRole('table')).toBeNull()
	})
	it('a plain Legend outside a ChartCard is a list, not buttons', () => {
		render(Legend, { items: [{ name: 'A' }, { name: 'B' }] })
		expect(screen.queryByRole('button')).toBeNull()
	})
})

describe('value axes', () => {
	it('runs from 0 to a round top by default, as ticks does', () => {
		expect(axisRange([3, 7])).toEqual({ min: 0, max: 8, ticks: [0, 4, 8] })
		expect(axisRange([87])).toEqual({ min: 0, ...{ max: ticks(87, 2).top, ticks: ticks(87, 2).ticks } })
		expect(axisRange([]).max).toBeGreaterThan(0)
	})
	it('reaches a reference line, with room above it', () => {
		expect(axisRange([0.8, 1.2], { reference: 5 }).max).toBe(6)
		expect(axisRange([90], { reference: 100 }).max).toBe(120)
	})
	it('hugs the data off zero, in two round steps', () => {
		expect(axisRange([2050, 2094], { zero: false })).toEqual({ min: 2050, max: 2100, ticks: [2050, 2075, 2100] })
		const r = axisRange([96.2, 97.8, 99.1], { zero: false })
		expect(r.min).toBeLessThanOrEqual(96.2)
		expect(r.max).toBeGreaterThanOrEqual(99.1)
		expect(r.ticks[1] - r.ticks[0]).toBeCloseTo(r.ticks[2] - r.ticks[1])
		// A value at or below 0 keeps the axis at 0.
		expect(axisRange([0, 5], { zero: false }).min).toBe(0)
	})
	it('starts at a given min, or lower for a value under it', () => {
		expect(axisRange([2050, 2094], { min: 2000 })).toEqual({ min: 2000, max: 2100, ticks: [2000, 2050, 2100] })
		expect(axisRange([1990, 2094], { min: 2000 }).min).toBe(1990)
	})
	it('gives values below 0 a round bottom and a tick at 0', () => {
		expect(axisRange([12, 20, 7, -1, -3])).toEqual({ min: -5, max: 20, ticks: [-5, 0, 20] })
		expect(axisRange([-3, -8])).toEqual({ min: -8, max: 0, ticks: [-8, 0] })
	})
	it('labels a tick below 0 with a minus sign', () => {
		expect(tickValue(-5)).toBe('−5')
		expect(tickValue(-2.5, 'percent')).toBe('−2.5%')
		expect(tickValue(-12000)).toBe('−12K')
	})
	it('a bar below the zero line hangs from it', () => {
		const d = barDown(10, 50, 20, 30)
		expect(d.startsWith('M10,50V')).toBe(true)
		expect(Number(d.match(/V([\d.]+)/)![1])).toBeGreaterThan(50)
		expect(barDown(10, 50, 20, 0)).toBe('')
	})
})

describe('reference lines and axes off zero', () => {
	const tickTexts = () => [...document.querySelectorAll('svg[role="img"] .parasol-chart-tick')].map((t) => t.textContent)
	const step = (img: HTMLElement) => fireEvent.keyDown(img, { key: 'ArrowRight' })

	it.each([LineChart, AreaChart])('%o draws a named, dashed reference line the axis reaches', (Chart) => {
		render(Chart, { labels: days, series: [{ name: 'Bounce rate', values: [1, 1.2, 0.8, 1.1, 0.9] }], format: 'percent', reference: { value: 5, label: 'Pause at 5%' } })
		expect(document.querySelector('.parasol-chart-reference')).not.toBeNull()
		expect(document.querySelector('.parasol-chart-reference-label')).toHaveTextContent('Pause at 5%')
		expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Pause at 5%')
		expect(tickTexts()).toContain('6%')
	})
	it.each([LineChart, AreaChart])('%o starts its axis near the data with zero={false}, with a middle tick', (Chart) => {
		render(Chart, { labels: days, series: [{ name: 'Subscribers', values: [2050, 2061, 2070, 2085, 2094] }], zero: false })
		expect(tickTexts()).toEqual(expect.arrayContaining(['2,050', '2,075', '2,100']))
		expect(tickTexts()).not.toContain('0')
	})
	it('LineChart starts its axis at a given min', async () => {
		render(LineChart, { labels: days, series: [{ name: 'Subscribers', values: [2050, 2061, 2070, 2085, 2094] }], min: 2000 })
		expect(tickTexts()).toEqual(expect.arrayContaining(['2,000', '2,050', '2,100']))
		// Still steps with the keys.
		await step(screen.getByRole('img'))
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('2,050')
	})
	it('LineChart keeps its axis at 0 by default', () => {
		render(LineChart, { labels: days, series: [{ name: 'Subscribers', values: [2050, 2061, 2070, 2085, 2094] }] })
		expect(tickTexts()).toContain('0')
		expect(document.querySelector('.parasol-chart-reference')).toBeNull()
	})
})

describe('BarChart below zero', () => {
	const tickTexts = () => [...document.querySelectorAll('svg[role="img"] .parasol-chart-tick')].map((t) => t.textContent)
	const step = (img: HTMLElement) => fireEvent.keyDown(img, { key: 'ArrowRight' })

	it('labels the axis below 0, at 0 and above', () => {
		render(BarChart, { labels: ['Mon', 'Tue', 'Wed'], series: [{ name: 'Net', values: [3, -2, 5] }] })
		expect(tickTexts()).toEqual(expect.arrayContaining(['−2', '0', '5']))
	})
	it('hangs a value below 0 from the zero line, and steps to it', async () => {
		render(BarChart, { labels: ['Mon', 'Tue', 'Wed'], series: [{ name: 'Net', values: [3, -2, 5] }] })
		const base = Number(document.querySelector('.parasol-chart-base')!.getAttribute('y1')) - 0.5
		const tue = document.querySelectorAll('.parasol-chart-mark')[1].querySelector('path')!.getAttribute('d')!
		const [, top, end] = tue.match(/^M[\d.]+,([\d.]+)V([\d.]+)/)!.map(Number)
		expect(Math.abs(top - base)).toBeLessThan(1)
		expect(end).toBeGreaterThan(base)
		const img = screen.getByRole('img')
		await step(img)
		await step(img)
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('Tue')
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('−2')
	})
	it('stacks parts below 0 downward and totals the net', async () => {
		render(BarChart, {
			labels: ['Mon'],
			series: [
				{ name: 'New', values: [12] },
				{ name: 'Canceled', values: [-4] },
			],
			stacked: true,
		})
		expect(tickTexts()).toEqual(expect.arrayContaining(['−4', '0', '12']))
		await step(screen.getByRole('img'))
		const tip = document.querySelector('[data-slot="chart-tooltip"]')!
		expect(tip).toHaveTextContent('Total')
		expect(tip).toHaveTextContent('8')
	})
	it('keeps its plain look with no value below 0', () => {
		render(BarChart, { labels: ['Mon', 'Tue'], series: [{ name: 'Visits', values: [3, 7] }] })
		expect(tickTexts().filter((t) => /\d/.test(t ?? ''))).toEqual(['0', '8'])
	})
})

describe('ChartCard keeps its size', () => {
	const sub = () => document.querySelector('.parasol-chart-card-sub')
	const step = (img: HTMLElement) => fireEvent.keyDown(img, { key: 'ArrowRight' })
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it('with follow on, the sub line names the focused mark in its one line', async () => {
		render(ChartCardHarness)
		await step(screen.getByRole('img', { name: /Line chart/ }))
		expect(sub()).toHaveTextContent('Mon')
	})
	it('with follow off, the headline and sub line stay put; the tooltip has the mark', async () => {
		// Reduced motion: the headline shows its value at once, not counting up.
		vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
		render(ChartCardHarness, { follow: false })
		await step(screen.getByRole('img', { name: /Line chart/ }))
		expect(sub()).toHaveTextContent('Nov 1 – Nov 5')
		expect(document.querySelector('.parasol-metric')).toHaveTextContent('18')
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent('Mon')
	})
	it('a card with no description never grows a sub line on hover', async () => {
		render(ChartCardHarness, { description: '' })
		expect(sub()).toBeNull()
		await step(screen.getByRole('img', { name: /Line chart/ }))
		expect(sub()).toBeNull()
	})
	it('loading stands skeletons in for the number and the chart, at the chart’s height', () => {
		render(ChartCardHarness, { loading: true })
		const card = screen.getByRole('region', { name: 'Visitors' })
		expect(card).toHaveAttribute('aria-busy', 'true')
		expect(screen.queryByRole('img', { name: /Line chart/ })).toBeNull()
		expect(document.querySelector('.parasol-metric')).toBeNull()
		const bars = card.querySelectorAll('[data-slot="skeleton"]')
		expect(bars).toHaveLength(2)
		expect((bars[1] as HTMLElement).style.height).toBe('160px')
		// The table button stays, disabled, so the header keeps its height.
		expect(screen.getByRole('button', { name: 'Show as table' })).toBeDisabled()
		expect(sub()).toHaveTextContent('Nov 1 – Nov 5')
	})
})

describe('KpiRow sub lines, tips and loading', () => {
	it('shows each tile’s sub line, and keeps the line for a tile without one', () => {
		render(KpiRow, { items: [{ label: 'New', value: 12, delta: 4, sub: 'vs. previous 30 days' }, { label: 'Total', value: 2094 }] })
		const subs = document.querySelectorAll('.parasol-kpi-sub')
		expect(subs).toHaveLength(2)
		expect(subs[0]).toHaveTextContent('vs. previous 30 days')
		expect(subs[1]).toHaveTextContent('')
	})
	it('a tip is an info button beside the tile, with its text in a tooltip', () => {
		render(KpiRow, { items: [{ label: 'Open rate', value: 46.5, format: 'percent', tip: 'Approximate: some mail apps load images for privacy.', href: '#opens' }] })
		const tip = screen.getByRole('button', { name: /About Open rate/ })
		expect(shellTipOf(tip)?.text).toBe('Approximate: some mail apps load images for privacy.')
		// Not inside the link: a link can't hold a button.
		expect(screen.getByRole('link').contains(tip)).toBe(false)
	})
	it('a row without tips has no info buttons', () => {
		render(KpiRow, { items: [{ label: 'Visitors', value: 10 }] })
		expect(screen.queryByRole('button')).toBeNull()
	})
	it('loading keeps the labels and draws skeletons at each row’s height', () => {
		render(KpiRow, { items: [{ label: 'New', value: 0, sub: 'vs. previous 30 days', values: [], href: '#new' }, { label: 'Total', value: 0 }], loading: true })
		const row = screen.getByRole('list', { name: 'Key numbers' })
		expect(row).toHaveAttribute('aria-busy', 'true')
		expect(screen.getByText('New')).toBeInTheDocument()
		// No number shows: only an invisible one holding the line's height.
		expect(document.querySelector('.parasol-kpi-num > .parasol-metric')).toBeNull()
		expect(row.querySelector('.parasol-kpi-ghost')).toHaveAttribute('aria-hidden', 'true')
		expect(screen.queryByRole('link')).toBeNull()
		// Number, sub line and sparkline, in both tiles.
		expect(row.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(6)
	})
})

describe('chart titles, totals and table headers', () => {
	const step = (img: HTMLElement) => fireEvent.keyDown(img, { key: 'ArrowRight' })
	const tip = () => document.querySelector('[data-slot="chart-tooltip"]')!
	const tipNames = () => [...tip().querySelectorAll('.parasol-chart-tip-row')].map((r) => r.children[1]?.textContent)
	const showTable = async () => {
		await fireEvent.click(screen.getByRole('button', { name: 'Show as table' }))
		return screen.getByRole('table')
	}
	const titles = ['Week of Dec 1, 2025', 'Week of Dec 8, 2025', 'Week of Dec 15, 2025']

	it.each(['line', 'bar', 'area'] as const)('a %s chart titles each point in full in the tooltip, the sub line, the table and what a screen reader hears; the axis keeps the short label', async (kind) => {
		render(ChartCardSeries, { kind, titles })
		const img = screen.getByRole('img', { name: /chart/ })
		await step(img)
		expect(tip().firstElementChild).toHaveTextContent('Week of Dec 1, 2025')
		expect(document.querySelector('.parasol-chart [aria-live="polite"]')).toHaveTextContent(/^Week of Dec 1, 2025, .*Small 1/)
		expect([...img.querySelectorAll('.parasol-chart-tick')].map((t) => t.textContent)).toContain('Mon')
		const table = await showTable()
		expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(titles)
	})
	it('without titles a point is named by its label', async () => {
		render(BarChart, { labels: days, series: [{ name: 'Sign-ups', values: [3, 5, 2, 8, 4] }] })
		await step(screen.getByRole('img'))
		expect(tip().firstElementChild).toHaveTextContent('Mon')
		expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Mon, Sign-ups 3')
	})
	it('the table’s first column has a heading: the card’s rowHeader, else the chart’s own, else Label', async () => {
		render(ChartCardSeries, { kind: 'bar', rowHeader: 'Week' })
		expect(within(await showTable()).getAllByRole('columnheader')[0]).toHaveTextContent('Week')
		cleanup()
		render(ChartCardSeries, { kind: 'line' })
		expect(within(await showTable()).getAllByRole('columnheader')[0]).toHaveTextContent('Label')
		cleanup()
		render(ChartCardSeries, { kind: 'donut' })
		expect(within(await showTable()).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Value', 'Share'])
	})
	it('a BarList in a ChartCard gives it a table of its rows', async () => {
		render(ChartCardSeries, { kind: 'barlist' })
		const table = await showTable()
		expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Value'])
		expect(within(table).getAllByRole('row').slice(1).map((r) => r.textContent)).toEqual(['/pricing4,210', '/docs3,120'])
	})
	it('a chart with a value below 0 lists its tooltip in the legend’s order on a column that has none', async () => {
		const series = [
			{ name: 'New', values: [12, 9, 4] },
			{ name: 'Canceled', values: [0, -2, -6] },
		]
		render(ChartCardSeries, { kind: 'bar', series, stacked: true, total: 'Net' })
		await step(screen.getByRole('img', { name: /Bar chart/ }))
		expect(tipNames()).toEqual(['New', 'Canceled', 'Net'])
	})
	it('a stacked BarChart’s total takes the app’s name in the tooltip and adds a column to the table', async () => {
		const series = [
			{ name: 'New', values: [12, 9, 4] },
			{ name: 'Canceled', values: [-4, -2, -6] },
		]
		render(ChartCardSeries, { kind: 'bar', series, stacked: true, total: 'Net' })
		await step(screen.getByRole('img', { name: /Bar chart/ }))
		expect(tipNames()).toEqual(['New', 'Canceled', 'Net'])
		expect(screen.getByText('Net', { selector: '[data-slot="chart-tooltip"] *' }).nextElementSibling).toHaveTextContent('8')
		const table = await showTable()
		expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Label', 'New', 'Canceled', 'Net'])
		expect(within(table).getByRole('row', { name: /Wed/ })).toHaveTextContent('Wed4−6−2')
	})
	it('without a total name a stacked tooltip says Total and the table has no total', async () => {
		render(ChartCardSeries, { kind: 'bar', stacked: true })
		await step(screen.getByRole('img', { name: /Bar chart/ }))
		expect(tipNames()).toEqual(['Big', 'Small', 'Total'])
		expect(within(await showTable()).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Label', 'Small', 'Big'])
	})
	it('a tooltip with a part below 0 lists the series in the legend’s order, those above 0 first', async () => {
		render(BarChart, {
			labels: ['Mon'],
			series: [
				{ name: 'Refunds', values: [-3] },
				{ name: 'New', values: [12] },
				{ name: 'Upgrades', values: [5] },
				{ name: 'Canceled', values: [-4] },
			],
			stacked: true,
		})
		await step(screen.getByRole('img'))
		expect(tipNames()).toEqual(['New', 'Upgrades', 'Refunds', 'Canceled', 'Total'])
	})
	it('ChartCard’s headline Delta is read with what it compares against, as a KpiRow tile’s is', () => {
		render(ChartCardHarness)
		expect(screen.getByRole('img', { name: '+4.2% vs previous period' })).toHaveTextContent('4.2%')
		cleanup()
		render(ChartCardHarness, { deltaLabel: 'vs. previous 30 days' })
		expect(screen.getByRole('img', { name: '+4.2% vs. previous 30 days' })).toBeInTheDocument()
		cleanup()
		render(KpiRow, { items: [{ label: 'Visitors', value: 10, delta: 4.2, sub: 'vs. previous 30 days' }] })
		expect(screen.getByRole('img', { name: '+4.2% vs. previous 30 days' })).toBeInTheDocument()
		// The sub line is in the Delta's name, so it isn't read a second time.
		expect(document.querySelector('.parasol-kpi-sub')).toHaveAttribute('aria-hidden', 'true')
	})
})

describe('-0 reads as 0', () => {
	it('in every formatter, with no sign on a value that rounds to 0', () => {
		for (const f of ['number', 'compact', 'currency', 'percent'] as const) {
			expect(formatValue(-0, f)).toBe(formatValue(0, f))
			expect(tickValue(-0, f)).toBe(tickValue(0, f))
			expect(exactValue(-0, f)).toBe(exactValue(0, f))
		}
		expect(formatValue(-0)).toBe('0')
		expect(formatValue(-0.004)).toBe('0')
		expect(formatValue(-0.001, 'percent')).toBe('0%')
		expect(exactValue(-0.001, 'currency')).toBe('$0.00')
		expect(formatValue(-0, (v) => String(v))).toBe('0')
		expect(formatValue(-0.4)).toBe('0')
		expect(formatValue(-0.6)).toBe('−1')
	})
	it('a Delta of −0.04 is no change: 0%, no arrow, no sign', () => {
		render(Delta, { value: -0.04 })
		const d = screen.getByRole('img', { name: '0% vs previous period' })
		expect(d.querySelector('.parasol-delta-arrow')).toBeNull()
		expect(d).not.toHaveAttribute('data-good')
	})
	it('a BarChart value of -0 draws no bar below the line and reads 0', async () => {
		render(BarChart, { labels: ['Mon', 'Tue'], series: [{ name: 'Net', values: [-0, 3] }] })
		expect([...document.querySelectorAll('svg[role="img"] .parasol-chart-tick')].map((t) => t.textContent)).not.toContain('−0')
		expect(document.querySelector('.parasol-chart-mark path')!.getAttribute('d')).toBe('')
		await fireEvent.keyDown(screen.getByRole('img'), { key: 'ArrowRight' })
		expect(document.querySelector('[data-slot="chart-tooltip"]')).toHaveTextContent(/Net\s*0$/)
	})
})
