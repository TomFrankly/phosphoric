<!--
  A label that morphs when its text changes (flourish 10, `text-morph`): the letters the old and
  new text share slide to their new places, the others fade out or in. For a button whose label
  swaps (Save → Saved, Follow → Following) or any short label that changes in place.

    <Button onclick={save}><TextMorph text={saved ? 'Saved' : 'Save'} /></Button>

  - Letters are matched in order (the second "o" with the second "o"), so a word that keeps its
    start keeps it still.
  - The text is the text as usual (copy, find and screen readers get the label); each letter is a
    box of its own only so it can move.
  - The label's width changes at once; the letters move over it. Transform and opacity only
    (design rule 12), on `motion/reorder`. Reduced motion, or the flourish off: the text just changes.
  - For a short label. Long or wrapping text should change in one step.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte'
	import { flourishOn } from '../../flourish/flag.svelte'
	import { playReorder, snapshotItems } from '../../motion/reorder'

	let {
		text,
		class: className,
	}: {
		/** The label; when it changes, the letters morph to the new text. */
		text: string
		/** Classes added to the label's outer element. */
		class?: string
	} = $props()

	/** Each letter with its key: the letter and which of its kind it is (the second "o"). */
	const letters = $derived.by(() => {
		const seen = new Map<string, number>()
		return [...text].map((c) => {
			const n = (seen.get(c) ?? 0) + 1
			seen.set(c, n)
			return { c, key: `${c}\u0000${n}` }
		})
	})
	const morphs = $derived(flourishOn('text-morph'))

	let el = $state<HTMLElement>()
	let last: string | null = null
	// Before the DOM shows the new text: where the letters are; once it does, move them.
	$effect.pre(() => {
		const now = text
		const was = last
		last = now
		if (was === null || was === now) return
		untrack(() => {
			if (!el || !morphs) return
			const root = el
			const snap = snapshotItems(root)
			void tick().then(() => playReorder(root, snap))
		})
	})
</script>

{#if morphs}
	<span bind:this={el} class={['parasol-text-morph', className]} data-slot="text-morph">{#each letters as l (l.key)}<span class="parasol-morph-letter" data-flip-key={l.key}>{l.c}</span>{/each}</span>
{:else}<span class={className} data-slot="text-morph">{text}</span>{/if}

<style>
	/* Holds the copies of letters that leave as they fade. */
	.parasol-text-morph {
		position: relative;
		display: inline-flex;
		white-space: pre;
	}
	.parasol-morph-letter {
		display: inline-block;
	}
</style>
