<!--
  One turn of an LLM chat in a ChatPane: the question (ChatBubble), what the model did
  (ChatToolCall, ChatStatus) and its answer (ChatAnswer, ChatActions or ChatError), a section gap
  from the next. ChatPane finds turns by `data-chat-turn`: the newest eases to the top when it is
  asked, and gets room under it for its answer.

    <ChatTurn id={turn.id}>
      <ChatBubble>{turn.question}</ChatBubble>
      <ChatAnswer markdown={turn.answer} streaming={turn.streaming} />
    </ChatTurn>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'

	let { id = '', class: cls = '', children }: {
		/** The turn's id, set as `data-chat-turn`. */
		id?: string
		/** Classes added to the turn. */
		class?: string
		/** The turn's parts: the question, what the model did and its answer. */
		children: Snippet
	} = $props()
</script>

<div
	class="chat-turn {cls}"
	data-chat-turn={id}>
	{@render children()}
</div>

<style>
	.chat-turn {
		padding: 0 0 var(--parasol-section-gap);
	}
</style>
