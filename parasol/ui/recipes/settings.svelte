<!--
  Recipe: an app's Settings. The kit's SettingsDialog, its pages listed once (SETTINGS_PAGES: the
  dialog's list and the palette's "Appearance settings"), and Appearance as the kit's
  AppearanceSettings. The shell recipe opens it from Settings at the sidebar's foot and from ⌘,.
  RECIPES.md quotes it.
-->
<script lang="ts" module>
	import type { SettingsPage } from '@parasolui/ui/desktop'

	export const SETTINGS_PAGES: SettingsPage[] = [{ id: 'appearance', label: 'Appearance', icon: 'lucide:palette', keywords: ['Theme', 'Dark mode', 'Light mode', 'Look'] }]
</script>

<script lang="ts">
	import { AppearanceSettings } from '@parasolui/ui/appearance-settings'
	import { SettingsDialog } from '@parasolui/ui/desktop'
	import type { LookState } from '@parasolui/ui/look'
	import type { ThemeState } from '@parasolui/ui/theme'

	let { open = $bindable(false), page = $bindable(null), theme, look }: { open?: boolean; page?: string | null; theme: ThemeState; look: LookState } = $props()
</script>

<SettingsDialog bind:open bind:page pages={SETTINGS_PAGES}>
	{#snippet content(p)}
		{#if p.id === 'appearance'}
			<AppearanceSettings {theme} {look} />
		{/if}
	{/snippet}
</SettingsDialog>
