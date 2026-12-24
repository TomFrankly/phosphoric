<script lang="ts">
	import * as Tabs from './tabs'
	import * as RadioGroup from './radio-group'
	import * as ToggleGroup from './toggle-group'
	let tab = $state('a')
	let radio = $state('x')
	let toggle = $state('l')
</script>

<Tabs.Root bind:value={tab}>
	<Tabs.List aria-label="Tabs">
		<Tabs.Trigger value="a">Alpha</Tabs.Trigger>
		<Tabs.Trigger value="b" disabled>Beta</Tabs.Trigger>
		<Tabs.Trigger value="c">Gamma</Tabs.Trigger>
	</Tabs.List>
</Tabs.Root>
<RadioGroup.Root bind:value={radio} aria-label="Radios">
	<RadioGroup.Item value="x" aria-label="X" />
	<RadioGroup.Item value="y" aria-label="Y" disabled />
	<RadioGroup.Item value="z" aria-label="Z" />
</RadioGroup.Root>
<ToggleGroup.Root type="single" bind:value={toggle} aria-label="Toggles">
	<ToggleGroup.Item value="l" aria-label="Left">L</ToggleGroup.Item>
	<ToggleGroup.Item value="c" aria-label="Center" disabled>C</ToggleGroup.Item>
	<ToggleGroup.Item value="r" aria-label="Right">R</ToggleGroup.Item>
</ToggleGroup.Root>
