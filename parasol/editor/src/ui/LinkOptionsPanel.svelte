<!--
  @component
  The format bar's link options, for a page whose links carry a rel (PageEditor's `linkOptions`):
  Open in new tab, Mark as nofollow and Mark as sponsored, named as WordPress's link settings name
  them. Each is a switch that changes the link's Markdown attribute block
  (`{rel="nofollow sponsored" target="_blank"}`, extensions/link: `setLinkOption`) and nothing else
  in it. It sits inside the bar, so flipping a switch never takes the caret out of the link.
-->
<script lang="ts">
	import { Switch } from '@parasolui/ui/switch'
	import type { LinkOption, LinkOptions } from '../extensions/link'

	let {
		options,
		onset,
	}: {
		/** What the link has on now. */
		options: LinkOptions
		onset: (option: LinkOption, on: boolean) => void
	} = $props()

	const rows: { option: LinkOption; label: string }[] = [
		{ option: 'newTab', label: 'Open in new tab' },
		{ option: 'nofollow', label: 'Mark as nofollow' },
		{ option: 'sponsored', label: 'Mark as sponsored' },
	]
</script>

<div class="pm-link-options absolute top-full right-0 mt-1 flex w-max flex-col rounded-md border border-parasol-menu-border bg-parasol-menu-bg p-1" role="group" aria-label="Link options" data-testid="link-options">
	{#each rows as row (row.option)}
		<label class="flex h-7 cursor-pointer items-center justify-between gap-6 rounded-sm px-1.5 text-label hover:bg-(--parasol-tint-hover)">
			{row.label}
			<Switch aria-label={row.label} checked={options[row.option]} onCheckedChange={(on) => onset(row.option, on)} data-testid="link-option-{row.option}" />
		</label>
	{/each}
</div>

<style>
	.pm-link-options {
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
