<script lang="ts">
	import Combobox from './combobox.svelte'
	type Row = { id: string; text: string; header?: boolean; off?: boolean }
	const rows: Row[] = [
		{ id: 'h1', text: 'Recent', header: true },
		...Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, text: `Row ${i}`, off: i === 11 })),
		{ id: 'h2', text: 'All', header: true },
		{ id: 'z', text: 'Zebra' },
	]
	let {
		onSelect = () => {},
		onHighlight,
		onListEnd,
		churn = 0,
	}: { onSelect?: (id: string) => void; onHighlight?: (id: string | null, how: string) => void; onListEnd?: () => void; churn?: number } = $props()
	// A new array of the same rows each time `churn` changes (a re-derive, a config reload).
	const shown = $derived.by(() => {
		void churn
		return rows.map((r) => ({ ...r }))
	})
</script>

<Combobox
	open
	search
	items={shown}
	key={(r) => r.id}
	label={(r) => r.text}
	header={(r) => !!r.header}
	disabled={(r) => !!r.off}
	listLabel="Things"
	onSelect={(r) => onSelect(r.id)}
	onHighlight={(r, how) => onHighlight?.(r?.id ?? null, how)}
	{onListEnd} />
