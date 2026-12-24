<!--
  @component
  Text that wraps inside its box even when it holds a long unbroken run (a file name, a slug, an
  address): it breaks at the run's separators first (`breakRuns`), and anywhere as a last resort,
  so nothing is cut off or pushes its container wider. Unlike `break-words`, the last resort also
  shrinks its smallest width, so a grid or flex cell holding it stops growing. It takes a class, so
  it works with a line clamp. Ordinary prose wraps as it always does.

    <BreakText text={file.name} />
    <BreakText text={title} class="line-clamp-2" />
-->
<script lang="ts">
	import type { ClassValue } from 'svelte/elements'
	import { breakRuns } from './breaks'

	let {
		text,
		class: className,
	}: {
		/** The text to show, broken at its runs' separators so it fits its box. */
		text: string
		/** Classes added to the text's element. */
		class?: ClassValue
	} = $props()
	const parts = $derived(breakRuns(text))
</script>

<span class={['parasol-break-text', className]}>{#each parts as part, i (i)}{#if i}<wbr />{/if}{part}{/each}</span>

<style>
	.parasol-break-text {
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
