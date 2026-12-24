<script lang="ts">
	import Combobox from './combobox.svelte'
	import { Root, Trigger } from '../select/index'
	const rows = ['Canada', 'Denmark', 'Japan'].map((text) => ({ id: text.toLowerCase(), text }))
	let { picked = $bindable<string | null>(null) }: { picked?: string | null } = $props()
	let query = $state('')
	const shown = $derived(rows.filter((r) => r.text.toLowerCase().includes(query.toLowerCase())))
</script>

<Combobox
	trigger="select"
	search
	bind:query
	size="sm"
	placeholder="Pick a country"
	triggerProps={{ 'aria-label': 'Country', 'data-testid': 'country' }}
	items={shown}
	key={(r) => r.id}
	label={(r) => r.text}
	selected={(r) => r.id === picked}
	onSelect={(r) => (picked = r.id)} />

<Root type="single"><Trigger size="sm" aria-label="Plain" data-testid="plain">Japan</Trigger></Root>
