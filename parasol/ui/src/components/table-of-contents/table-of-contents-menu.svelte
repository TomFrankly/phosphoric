<!--
  The Table of contents choice for a page's ⋯ menu: a submenu with Left, Right and Off, the picked
  one checked. It changes the app's one setting (tocSetting), remembered in this browser. Place it
  inside a DropdownMenu.Content.

    <DropdownMenu.Content>…<TableOfContentsMenu />…</DropdownMenu.Content>
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import * as DropdownMenu from '../dropdown-menu'
	import { TOC_PLACEMENTS, tocSetting, type TocPlacement } from './setting.svelte'

	let {
		open = $bindable(false),
	}: {
		/** The submenu is open. Bindable. */
		open?: boolean
	} = $props()
</script>

<DropdownMenu.Sub bind:open>
	<DropdownMenu.SubTrigger data-testid="toc-menu"><ParasolIcon name="lucide:list" />Table of contents</DropdownMenu.SubTrigger>
	<DropdownMenu.SubContent class="min-w-40">
		<DropdownMenu.RadioGroup value={tocSetting.placement} onValueChange={(v) => (tocSetting.placement = v as TocPlacement)}>
			{#each TOC_PLACEMENTS as p (p.value)}
				<DropdownMenu.RadioItem value={p.value} data-testid="toc-{p.value}">{p.label}</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.SubContent>
</DropdownMenu.Sub>
