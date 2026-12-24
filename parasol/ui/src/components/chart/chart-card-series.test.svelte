<!-- Test fixture for chart.test.ts: a ChartCard with a Legend over a two-series chart (`kind`), or a BarList or DonutChart. -->
<script lang="ts">
	import { AreaChart, BarChart, BarList, ChartCard, DonutChart, LineChart, type ChartSeries } from './index'

	let {
		kind = 'line',
		titles,
		rowHeader,
		total,
		stacked = false,
		series = [
			{ name: 'Small', values: [1, 2, 3] },
			{ name: 'Big', values: [100, 200, 300] },
		],
	}: { kind?: 'line' | 'bar' | 'area' | 'barlist' | 'donut'; titles?: string[]; rowHeader?: string; total?: string; stacked?: boolean; series?: ChartSeries[] } = $props()
	const labels = ['Mon', 'Tue', 'Wed']
</script>

<ChartCard title="Visits" legend={series.map((s) => ({ name: s.name }))} {rowHeader}>
	{#if kind === 'bar'}
		<BarChart {labels} {titles} {series} {total} {stacked} />
	{:else if kind === 'area'}
		<AreaChart {labels} {titles} {series} />
	{:else if kind === 'barlist'}
		<BarList items={[{ name: '/pricing', value: 4210 }, { name: '/docs', value: 3120 }]} />
	{:else if kind === 'donut'}
		<DonutChart parts={[{ name: 'Desktop', value: 60 }, { name: 'Mobile', value: 40 }]} />
	{:else}
		<LineChart {labels} {titles} {series} />
	{/if}
</ChartCard>
