<!--
  The panel a PaneTabs or DocTabs row shows: role="tabpanel", labelled by its tab, and a Tab stop
  of its own (rule: a panel with nothing focusable can still be reached). Give it the row's `id`
  and the open tab's `value`; render only the open one.

    <PaneTabs id="inspector" bind:value items={TABS} label="Inspector" />
    <TabPanel tabs="inspector" {value}>…</TabPanel>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import type { HTMLAttributes } from 'svelte/elements'
	import { tabIds } from './ids'

	let {
		tabs,
		value,
		focusable = true,
		children,
		class: cls = '',
		...rest
	}: HTMLAttributes<HTMLDivElement> & {
		/** The tab row's `id`. */
		tabs: string
		/** The tab this panel belongs to. */
		value: string
		/** A Tab stop of its own; turn it off when the panel starts with something focusable. */
		focusable?: boolean
		/** The panel's content. */
		children?: Snippet
	} = $props()

	const ids = $derived(tabIds(tabs))
</script>

<div
	{...rest}
	role="tabpanel"
	id={ids.panel(value)}
	aria-labelledby={ids.tab(value)}
	tabindex={focusable ? 0 : undefined}
	class="parasol-focus-inset {cls}"
>
	{@render children?.()}
</div>
