<!-- Reads the nearest Sidebar's mode through getSidebarMode, as an app's own rows do, for stack.test.ts. -->
<script lang="ts">
	import { getSidebarMode } from './sidebar'

	const mode = getSidebarMode()
</script>

<li data-testid="mode-probe">{mode()}</li>
