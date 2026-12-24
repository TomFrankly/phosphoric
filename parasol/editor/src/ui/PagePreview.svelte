<!--
  A page drawn small and still: a card's "Page content" preview. The page's first `blocks` blocks
  (all of them when left out) in the editor's own look, at a card's reading size, cut at
  `maxHeight` (px) with a fade where it's cut. Nothing in it takes a click or the focus: the card
  around it does.

    <PagePreview doc={source.body(id)} blocks={5} />
-->
<script lang="ts">
	import { previewFragment } from './preview'

	let { doc, blocks, maxHeight, class: className = '' }: {
		/** The page: its saved JSON, as PageEditor's `doc`. */
		doc: unknown
		/** How many of the page's first blocks show; left out, all of them. */
		blocks?: number
		/** The height (px) the preview is cut at, with a fade where it's cut. */
		maxHeight?: number
		/** Classes added to the preview's element. */
		class?: string
	} = $props()

	const fill = (el: HTMLElement) => {
		$effect(() => {
			el.replaceChildren(previewFragment(doc, blocks))
		})
	}
	let cut = $state(false)
	const watch = (el: HTMLElement) => {
		const read = () => (cut = el.scrollHeight > el.clientHeight + 1)
		const ro = new ResizeObserver(read)
		ro.observe(el)
		if (el.firstElementChild) ro.observe(el.firstElementChild)
		return () => ro.disconnect()
	}
</script>

<div class="pm-preview {className}" class:cut style:max-height={maxHeight ? `${maxHeight}px` : null} inert aria-hidden="true" data-testid="page-preview" {@attach watch}>
	<div class="pm-doc" {@attach fill}></div>
</div>

<style>
	/* A card's type: the page's look a few steps smaller, so a few blocks fit a card. */
	.pm-preview {
		--parasol-type-page-body: var(--parasol-type-label);
		--parasol-leading-page-body: 1.45;
		--parasol-type-page-h1: var(--parasol-type-body);
		--parasol-type-page-h2: var(--parasol-type-label);
		--parasol-type-page-h3: var(--parasol-type-label);
		overflow: hidden;
		min-height: 0;
		color: var(--foreground);
		pointer-events: none;
	}
	/* Not `* + *`: the page's own gap rule says why (editor-doc.css). */
	.pm-preview :global(.pm-doc > :where(:not(:first-child))) {
		margin-top: var(--parasol-space-1-5);
	}
	.pm-preview :global(.pm-doc > :is(h1, h2, h3)) {
		margin-top: var(--parasol-space-2);
		margin-bottom: 0;
	}
	.pm-preview :global(.pm-doc > :first-child) {
		margin-top: 0;
	}
	.pm-preview :global(.ref-image),
	.pm-preview :global(.ref-media video) {
		max-height: none;
		margin-block: 0;
	}
	.pm-preview :global(.ref-media) {
		margin: 0;
		padding: 0;
	}
	.pm-preview :global(.pm-preview-embed) {
		padding: var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		background: var(--muted);
		color: var(--muted-foreground);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Cut short: the last line fades out instead of ending mid-letter. */
	.pm-preview.cut {
		mask-image: linear-gradient(to bottom, #000 calc(100% - var(--parasol-space-8)), transparent);
	}
</style>
