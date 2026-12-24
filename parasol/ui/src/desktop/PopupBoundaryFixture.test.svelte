<script lang="ts">
	import DesktopShell from './DesktopShell.svelte'
	import PopupBoundaryProbe from './PopupBoundaryProbe.test.svelte'

	let { seen }: { seen: (boundary: Element | undefined) => void } = $props()
</script>

<DesktopShell><PopupBoundaryProbe {seen} /></DesktopShell>
