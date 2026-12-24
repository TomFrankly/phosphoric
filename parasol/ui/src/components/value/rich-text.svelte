<!--
  Rich text as a value (a cell, a card, a detail pane): paragraphs of runs drawn with their marks,
  bold, italic, underline, strikethrough and links. On one line (the default) the paragraphs run on
  with a space between and the end is an ellipsis; with `wrap` each paragraph is its own line and
  long words break. A run's link opens in a new tab only when the link guard passes it (webHref,
  design rule 75); anything else shows as its text.

    <RichText value={[[{ text: 'Ships ' }, { text: 'Friday', bold: true }]]} />
    <RichText value={row.notes} wrap />
-->
<script lang="ts">
	import type { ClassValue } from 'svelte/elements'
	import { webHref } from './fit'
	import type { RichParas, RichRun } from './rich'

	let {
		value,
		wrap = false,
		muted = false,
		class: className,
	}: {
		/** Paragraphs of runs (see `cleanRich` for reading untyped data). */
		value: RichParas
		/** Every paragraph on its own line(s), instead of one line ending in an ellipsis. */
		wrap?: boolean
		/** Muted, as a value worked out rather than typed. */
		muted?: boolean
		/** Classes added to the text's outer element. */
		class?: ClassValue
	} = $props()
</script>

{#snippet run(r: RichRun)}
	{@const href = r.link ? webHref(r.link) : null}
	{#if href}<a {href} target="_blank" rel="noopener noreferrer" class:b={r.bold} class:i={r.italic} class:u={r.underline} class:s={r.strike} onpointerdown={(e) => e.stopPropagation()}>{r.text}</a>{:else if r.bold || r.italic || r.underline || r.strike}<span class:b={r.bold} class:i={r.italic} class:u={r.underline} class:s={r.strike}>{r.text}</span>{:else}{r.text}{/if}
{/snippet}

<span class={['parasol-rich', className]} class:wrap class:muted data-rich>
	{#each value as para, p (p)}{#if wrap}<span class="parasol-rich-p">{#each para as r, i (i)}{@render run(r)}{/each}</span>{:else}{#if p}{' '}{/if}{#each para as r, i (i)}{@render run(r)}{/each}{/if}{/each}
</span>

<style>
	.parasol-rich {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
	}
	.parasol-rich.wrap {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.parasol-rich.muted {
		color: var(--muted-foreground);
	}
	/* An empty paragraph keeps its line. */
	.parasol-rich-p {
		display: block;
		min-height: 1lh;
	}
	.b {
		font-weight: 600;
	}
	.i {
		font-style: italic;
	}
	.u {
		text-decoration-line: underline;
	}
	.s {
		text-decoration-line: line-through;
	}
	.u.s {
		text-decoration-line: underline line-through;
	}
	/* As LinkValue draws a link: the text's colour, a soft underline. */
	a {
		color: inherit;
		text-decoration-line: underline;
		text-decoration-color: color-mix(in oklab, currentColor 35%, transparent);
		text-underline-offset: var(--parasol-space-0-5);
	}
	a.s {
		text-decoration-line: underline line-through;
	}
</style>
