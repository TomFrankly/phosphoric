<!--
  A tab's count: a number after the tab's name (the rows a view or a relation holds), muted, in
  tabular figures, with the locale's separators ("1,065"). `null` is a count that isn't known yet: a placeholder two figures wide, at the
  figures' height, so the tab is already the width a one- or two-figure count gives it and doesn't
  move when the number arrives (three figures or more may grow it). Tabular figures keep a count
  steady as it changes within its figures (1,065 → 1,066); a count gaining a figure grows the tab
  by one figure, and at a thousand by the separator too. SegmentedControl draws it for an
  option's `count`, and a page's and a view's tabs use it in their own tab insides. The tab's
  accessible name holds the number (`tabCountName`, "Open, 2"); while it loads, only the name.

    <span class="parasol-seg-label">{name}</span><TabCount count={n} />
-->
<script lang="ts">
	import Skeleton from '../components/skeleton/skeleton.svelte'
	import { tabCountText } from './tab-count'

	let {
		count,
		'data-testid': testid,
	}: {
		/** The number, or null while it isn't known yet (a placeholder holds its room). */
		count: number | null
		/** The count's data-testid. */
		'data-testid'?: string
	} = $props()
</script>

{#if count === null}
	<span class="parasol-tab-count" data-testid={testid} data-wait><Skeleton width="2ch" height="0.75em" /></span>
{:else}
	<span class="parasol-tab-count" data-testid={testid}>{tabCountText(count)}</span>
{/if}

<style>
	/* At least the placeholder's two figures wide, figures at the start: a one- or two-figure count
	   arriving changes no tab's width. */
	.parasol-tab-count {
		display: inline-block;
		min-width: 2ch;
		text-align: start;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
		font-weight: 400;
	}
	.parasol-tab-count[data-wait] {
		display: inline-flex;
		align-items: center;
	}
</style>
