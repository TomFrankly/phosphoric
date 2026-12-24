<!-- PageTableOfContents over a scrolling page, for table-of-contents.test.ts. -->
<script lang="ts">
	import PageTableOfContents from './page-table-of-contents.svelte'
	let { side = 'left', html }: { side?: 'left' | 'right'; html: string } = $props()
	let scroller = $state<HTMLElement>()
	let root = $state<HTMLElement>()
</script>

<div style="position: relative">
	<div data-testid="scroller" bind:this={scroller}>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		<article data-testid="page" bind:this={root}>{@html html}</article>
	</div>
	<PageTableOfContents {root} {scroller} {side} />
</div>
