<script lang="ts">
	// Two layers, one opened from the other; `rows` is something else the one under reads.
	import { untrack } from 'svelte'
	import { backLayer } from './back-layer.svelte'

	let { at }: { at: { dialog: boolean; page: string; rows: number } } = $props()
	const layers = untrack(() => at)
	backLayer({ open: () => layers.dialog && layers.rows > 0, close: () => (layers.dialog = false), when: () => true })
	backLayer({ open: () => !!layers.page, close: () => (layers.page = ''), when: () => true })
</script>
