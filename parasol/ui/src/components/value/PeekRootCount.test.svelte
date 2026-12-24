<!-- For hover-peek.test.ts: the popover's Root, counted as it is made. -->
<script lang="ts" module>
	export const made = { count: 0 }
</script>

<script lang="ts">
	import Root from '../popover/popover.svelte'
	let { open = $bindable(false), ...rest }: { open?: boolean; [k: string]: unknown } = $props()
	made.count++
</script>

<Root bind:open {...rest} />
