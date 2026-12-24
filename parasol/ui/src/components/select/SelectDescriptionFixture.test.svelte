<!-- An open Select with a disabled item that says why (select-item.test.ts). -->
<script lang="ts">
	import * as Select from './index'
</script>

<Select.Root type="single" open value="a">
	<Select.Trigger aria-label="Provider">A</Select.Trigger>
	<Select.Content>
		<Select.Item value="a" label="Hosted" />
		<Select.Item value="b" label="Deepgram" disabled description="Add an API key in Settings" />
	</Select.Content>
</Select.Root>
