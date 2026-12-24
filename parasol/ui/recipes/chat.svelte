<!--
  Recipe: an LLM chat (ChatPane, ChatTurn, ChatBubble, ChatToolCall, ChatAnswer, ChatActions,
  ChatStarters, ChatComposer). `reply` stands in for the app's model. RECIPES.md quotes it.
-->
<script lang="ts">
	import { ChatActions, ChatAnswer, ChatBubble, ChatComposer, ChatPane, ChatStarters, ChatStatus, ChatToolCall, ChatTurn } from '@parasolui/ui/chat'
	import { EmptyState } from '@parasolui/ui/desktop'

	type Turn = { id: number; question: string; answer: string; streaming: boolean; tool?: 'running' | 'done' }

	let turns = $state<Turn[]>([])
	let asked = $state(0)
	let running = $state(false)
	let pane = $state<ReturnType<typeof ChatPane> | null>(null)
	let timer: ReturnType<typeof setInterval> | undefined

	/** The app's model goes here: it streams the answer into `turn.answer`. */
	function reply(turn: Turn) {
		running = true
		turn.answer = ''
		turn.streaming = true
		turn.tool = 'running'
		const words = 'Runes are compiler hints: **$state** makes a value reactive.'.split(' ')
		timer = setInterval(() => {
			turn.tool = 'done'
			turn.answer += (turn.answer ? ' ' : '') + words.shift()
			if (!words.length) stop()
		}, 120)
	}

	function stop() {
		clearInterval(timer)
		const turn = turns[turns.length - 1]
		if (turn) turn.streaming = false
		running = false
	}

	function ask(question: string) {
		turns.push({ id: Date.now(), question, answer: '', streaming: true })
		asked++
		reply(turns[turns.length - 1])
	}

	function rewind(i: number) {
		stop()
		turns.splice(i)
	}
</script>

<!-- ChatPane fills its parent, so the parent needs a height. -->
<div class="flex h-full min-h-0 flex-col">
	<ChatPane bind:this={pane} {asked} isEmpty={!turns.length}>
		{#snippet empty()}
			<EmptyState icon="lucide:sparkles" title="Ask about Svelte" align="start" />
			<ChatStarters items={[{ text: 'What are runes?', icon: 'lucide:sparkles' }, { text: 'Search the docs for $effect', icon: 'lucide:search' }]} onpick={ask} />
		{/snippet}
		{#each turns as turn, i (turn.id)}
			<ChatTurn id={String(turn.id)}>
				<ChatBubble>
					{turn.question}
					{#snippet actions()}<ChatActions align="end" copy={turn.question} onrewind={() => rewind(i)} />{/snippet}
				</ChatBubble>
				{#if turn.tool}
					<ChatToolCall name="Search docs" summary="“runes”" status={turn.tool}>
						<code class="text-label">2 pages: Runes, $state</code>
					</ChatToolCall>
				{/if}
				{#if turn.streaming && !turn.answer}
					<ChatStatus label="Thinking" />
				{:else}
					<ChatAnswer markdown={turn.answer} streaming={turn.streaming} onreveal={() => pane?.update()} />
					{#if !turn.streaming}
						<ChatActions copy={turn.answer} onagain={i === turns.length - 1 && !running ? () => reply(turn) : undefined} />
					{/if}
				{/if}
			</ChatTurn>
		{/each}
		{#snippet composer()}
			<ChatComposer placeholder="Ask about Svelte…" {running} onsubmit={ask} onstop={stop} />
		{/snippet}
	</ChatPane>
</div>
