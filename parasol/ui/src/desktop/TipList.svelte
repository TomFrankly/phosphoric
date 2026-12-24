<!--
  Every one-time tip the app declared (a Tips, @parasolui/ui/tips), as SettingRows: its name, where it
  shows, whether it has shown, and a switch that is on while it will show (`tips.on`: a tip about
  many things, as the palette's one per command, stays on after showing for some, until it is
  turned off). Turning one on shows it again (for testing, or for someone who wants the tips
  back); off records it as seen, and then it shows for nothing. Show all
  again turns every one back on. For a Settings or Dev Tools page.

    <TipList {tips} />
-->
<script lang="ts">
	import { Button } from '../components/button'
	import { Switch } from '../components/switch'
	import type { Tips } from '../tips.svelte'
	import SettingRow from './SettingRow.svelte'

	let { tips }: {
		/** The app's one-time tips, each listed as a row. */
		tips: Tips
	} = $props()

	function state(id: string): string {
		const n = tips.count(id)
		if (!n) return 'Not shown yet'
		return n > 1 ? `Shown for ${n} things` : 'Shown'
	}
</script>

<div class="parasol-tip-list">
	{#each tips.list() as t (t.id)}
		<SettingRow label={t.name} description="{t.where} {state(t.id)}.">
			<Switch checked={tips.on(t.id)} onCheckedChange={(on) => (on ? tips.reset(t.id) : tips.see(t.id))} aria-label="Show {t.name}" />
		</SettingRow>
	{:else}
		<p class="parasol-tip-list-empty">No tips yet.</p>
	{/each}
	{#if tips.list().length}
		<div class="parasol-tip-list-foot">
			<Button variant="secondary" size="sm" onclick={() => tips.resetAll()}>Show all again</Button>
		</div>
	{/if}
</div>

<style>
	.parasol-tip-list-foot {
		display: flex;
		justify-content: flex-end;
		margin-top: var(--parasol-space-2);
	}
	.parasol-tip-list-empty {
		margin: 0;
		color: var(--muted-foreground);
	}
</style>
