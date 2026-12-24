<script lang="ts">
	import DesktopShell from './DesktopShell.svelte'
	import { shellTooltip } from './shellTooltip.svelte'
	import SidebarItem from './SidebarItem.svelte'
</script>

<DesktopShell>
	<button type="button" data-testid="plain" {@attach shellTooltip('Reload')}>Reload</button>
	<button type="button" data-testid="keys" {@attach shellTooltip({ text: 'Fit everything', keys: '⇧1' })}>Fit</button>
	<button type="button" data-testid="menu" aria-haspopup="menu" aria-expanded="false" {@attach shellTooltip('More actions')}>⋯</button>
	<SidebarItem icon="lucide:search" label="Search commands" title={{ text: 'Search commands', keys: '⌘K' }} data-testid="sidebar-search" />
</DesktopShell>
