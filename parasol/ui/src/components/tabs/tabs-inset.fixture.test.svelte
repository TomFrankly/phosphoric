<script lang="ts">
	import * as Tabs from '.'
	let { variant }: { variant: 'default' | 'line' } = $props()
</script>

<Tabs.Root value="a">
	<Tabs.List {variant} aria-label="Tabs">
		<Tabs.Trigger value="a">Alpha</Tabs.Trigger>
		<Tabs.Trigger value="b">Beta</Tabs.Trigger>
	</Tabs.List>
	<Tabs.Content value="a" class="py-1">Panel</Tabs.Content>
</Tabs.Root>
