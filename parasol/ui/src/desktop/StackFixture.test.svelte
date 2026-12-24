<!-- A DesktopShell with `stack`, for stack.test.ts: two rows that go somewhere, one that acts in place, a tab bar and home's search. -->
<script lang="ts">
	import DesktopShell from './DesktopShell.svelte'
	import PageHeader from './PageHeader.svelte'
	import Sidebar from './Sidebar.svelte'
	import SidebarItem from './SidebarItem.svelte'
	import SidebarSection from './SidebarSection.svelte'
	import TabBar from './TabBar.svelte'
	import SettingsDialog from './SettingsDialog.svelte'
	import StackProbe from './StackProbe.test.svelte'
	import SidebarModeProbe from './SidebarModeProbe.test.svelte'
	import type { SidebarMode } from './sidebar'

	let { embedded = true, fill = 'parent', searched = [], mode = 'open', density = 'desktop', settings = false }: { embedded?: boolean; fill?: 'parent' | 'window'; searched?: string[]; mode?: SidebarMode; density?: 'desktop' | 'large'; settings?: boolean } = $props()
	let pushed = $state(false)
	let narrow = $state(false)
	let page = $state('mail')
	let tab = $state('home')
</script>

<DesktopShell stack {embedded} {fill} {density} bind:pushed bind:narrow onsearch={() => searched.push('home')}>
	{#snippet sidebar()}
		<Sidebar title="Acme" {mode}>
			<SidebarSection>
				<SidebarItem icon="lucide:mail" label="Mail" active={page === 'mail'} onclick={() => (page = 'mail')} />
				<SidebarItem icon="lucide:folder" label="Files" active={page === 'files'} onclick={() => (page = 'files')} />
				<SidebarItem icon="lucide:search" label="Find" push={false} onclick={() => searched.push('row')} />
				<SidebarModeProbe />
			</SidebarSection>
			<SettingsDialog open={settings} pages={[{ id: 'appearance', label: 'Appearance' }]}>
				{#snippet content(p)}{p.label} settings{/snippet}
			</SettingsDialog>
		</Sidebar>
	{/snippet}
	{#snippet tabBar()}
		<TabBar items={[{ id: 'home', label: 'Home', icon: 'lucide:house' }, { id: 'new', label: 'New', icon: 'lucide:plus', onclick: () => (pushed = true) }]} bind:value={tab} />
	{/snippet}
	<PageHeader title={page} sidebarToggle />
	<StackProbe />
</DesktopShell>
<p data-testid="state">{pushed ? 'page' : 'home'} {narrow ? 'narrow' : 'wide'}</p>
