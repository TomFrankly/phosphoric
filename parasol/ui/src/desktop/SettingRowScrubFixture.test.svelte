<script lang="ts">
	import SettingRow from './SettingRow.svelte'

	let { size = $bindable(16) }: { size?: number } = $props()
</script>

<!-- Options read from the value (its step), so the row gets a new options object as it changes. -->
<SettingRow label="Size" size="sm" scrub={{ get: () => size, set: (v) => (size = v), min: 1, max: 200, step: size > 100 ? 2 : 1, perPx: 1, reset: 16 }} changed={size !== 16}>
	<output data-testid="size">{size}</output>
</SettingRow>
