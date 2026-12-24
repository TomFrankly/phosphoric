<!--
  One answer in an LLM chat, as reading text (ChatMarkdown). While it streams, the text is
  revealed at an even pace (StreamReveal), so a fast model reads as steady writing rather than
  bursts, always ending on a whole word and holding back Markdown that can't render yet. The newest
  words fade in (`fade`, on) wherever they land, table cells included (ChatMarkdown, fresh-text.ts):
  each starts at its own age, so the HTML being rebuilt as the answer grows never restarts it. An
  answer that was finished before it was drawn shows at once, with no fade.

    <ChatAnswer markdown={turn.text} streaming={turn.streaming} onreveal={pane.update} />
-->
<script lang="ts">
	import { onDestroy, untrack } from 'svelte'
	import ChatMarkdown from './ChatMarkdown.svelte'
	import { StreamReveal } from './stream-reveal'

	let {
		markdown,
		streaming = false,
		onreveal,
		collapseCode = false,
		fade = true,
		class: cls = '',
	}: {
		/** The answer's text as Markdown; while streaming, the text so far. */
		markdown: string
		/** The model is still writing. */
		streaming?: boolean
		/** The shown text changed (ChatPane keeps its jump button current from this). */
		onreveal?: () => void
		/** Tall code blocks start collapsed (ChatMarkdown). */
		collapseCode?: boolean
		/** The newest words fade in as they arrive (off under reduced motion). */
		fade?: boolean
		/** Classes added to the answer's wrapper. */
		class?: string
	} = $props()

	let shown = $state(untrack(() => (streaming ? '' : markdown)))
	let revealing = $state(false)

	const reveal = new StreamReveal((text, settled) => {
		shown = text
		revealing = !settled
	})
	const startedDone = untrack(() => !streaming)
	onDestroy(() => reveal.stop())

	$effect(() => {
		const text = markdown
		const live = streaming
		untrack(() => {
			if (!live && !reveal.active) {
				reveal.update(text, true, true)
				return
			}
			reveal.update(text, !live)
		})
	})

	$effect(() => {
		void shown
		const frame = requestAnimationFrame(() => onreveal?.())
		return () => cancelAnimationFrame(frame)
	})
</script>

<div
	class={cls}
	data-chat-answer={streaming || revealing ? 'writing' : 'done'}>
	{#if shown}<ChatMarkdown
			text={shown}
			{collapseCode}
			fade={fade && !startedDone} />{/if}
</div>

