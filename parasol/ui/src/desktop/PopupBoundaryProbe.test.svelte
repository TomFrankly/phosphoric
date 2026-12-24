<script lang="ts">
	import { popupBoundary } from '../portal'

	let { seen }: { seen: (boundary: Element | undefined) => void } = $props()
	const boundary = popupBoundary()
	$effect(() => seen(boundary()))
</script>
