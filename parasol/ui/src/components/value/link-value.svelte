<!--
  A web address as a value: shown without its scheme and `www.`, opening in a new tab. On one
  line it ends in an ellipsis where it runs out of room; with `wrap` it breaks after its separators
  (`/ . ? &`, breakRuns), and anywhere only as a last resort. Use it
  for a URL in a table cell, a card or a detail pane; a link inside a sentence is a plain `<a>`.
  A `mailto:` or `tel:` address shows without its scheme, or as `label` when given (a phone number as typed).
  The value may come from a file or an API, so only a web, mail or phone address becomes a link (webHref);
  anything else, `javascript:` included, shows as plain text.

    <LinkValue href="https://www.example.com/spec" />
    <LinkValue href={row.spec} wrap />
-->
<script lang="ts">
	import type { ClassValue } from 'svelte/elements'
	import { linkLabel, webHref } from './fit'
	import { breakRuns } from './breaks'

	let {
		href,
		wrap = false,
		label,
		class: className,
	}: {
		/** The full address, with its scheme. */
		href: string
		/** Break onto more lines instead of ending in an ellipsis. */
		wrap?: boolean
		/** What it shows, when not the address itself ("(555) 010-2030" for `tel:+5550102030`). */
		label?: string
		/** Classes added to the link. */
		class?: ClassValue
	} = $props()

	const safe = $derived(webHref(href))
</script>

{#snippet text(t: string)}{#if wrap}{#each breakRuns(t) as part, i (i)}{#if i}<wbr />{/if}{part}{/each}{:else}{t}{/if}{/snippet}

{#if safe}
	<a class={['parasol-link-value', className]} class:wrap href={safe} target="_blank" rel="noopener noreferrer" onpointerdown={(e) => e.stopPropagation()}>{@render text(label ?? linkLabel(href))}</a>
{:else}
	<span class={['parasol-link-value plain', className]} class:wrap>{@render text(label ?? href)}</span>
{/if}

<style>
	.parasol-link-value {
		display: block;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--foreground);
		text-decoration: underline;
		text-decoration-color: color-mix(in oklab, currentColor 35%, transparent);
		text-underline-offset: var(--parasol-space-0-5);
	}
	.parasol-link-value.plain {
		text-decoration: none;
	}
	.parasol-link-value.wrap {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
