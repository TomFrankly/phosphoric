<!-- The command box: a list to search, a line to fill in, or a question to answer. -->
<script module lang="ts">
	export type Command = { label: string; hint?: string; run: () => void }
	export type Ask =
		| { kind: 'list'; title: string; commands: Command[] }
		| { kind: 'line'; title: string; value: string; done: (value: string) => void }
</script>

<script lang="ts">
	import { tick } from 'svelte'

	let { ask, close }: { ask: Ask; close: () => void } = $props()

	// svelte-ignore state_referenced_locally (each question gets a box of its own)
	let text = $state(ask.kind === 'line' ? ask.value : '')
	let at = $state(0)
	let list = $state<HTMLElement>()
	const found = $derived.by(() => {
		if (ask.kind !== 'list') return []
		const words = text.toLowerCase().split(/\s+/).filter(Boolean)
		return ask.commands.filter((c) => words.every((w) => c.label.toLowerCase().includes(w)))
	})

	function start(input: HTMLInputElement) {
		input.focus()
		// Leaves the extension out, as a file manager does.
		const dot = input.value.lastIndexOf('.')
		input.setSelectionRange(0, dot > 0 ? dot : input.value.length)
	}
	function choose(command: Command | undefined) {
		if (!command) return
		close()
		command.run()
	}
	async function key(e: KeyboardEvent) {
		if (e.isComposing) return
		if (e.key === 'Escape') close()
		else if (e.key === 'Enter') {
			if (ask.kind === 'list') choose(found[at])
			else if (text.trim()) {
				// Closing takes the question away.
				const { done } = ask
				const answer = text
				close()
				done(answer)
			}
		} else if (ask.kind === 'list' && found.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
			at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length
			await tick()
			list?.children[at]?.scrollIntoView({ block: 'nearest' })
		} else return
		e.preventDefault()
		e.stopPropagation()
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (a press beside the box closes it; Escape does too) -->
<div class="cover" data-overlay onpointerdown={(e) => e.target === e.currentTarget && close()}>
	<div class="ask" role="dialog" aria-label={ask.title}>
		<div class="head">{ask.title}</div>
		<label class="line">
			<span aria-hidden="true">&gt;</span>
			<input
				bind:value={text}
				{@attach start}
				oninput={() => (at = 0)}
				onkeydown={key}
				aria-label={ask.title}
				spellcheck="false"
				autocomplete="off"
				{...ask.kind === 'list' ? { role: 'combobox', 'aria-expanded': true, 'aria-controls': 'found', 'aria-activedescendant': found.length ? `found-${at}` : undefined } : {}}
			/>
		</label>
		{#if ask.kind === 'list'}
			<div class="found" id="found" role="listbox" aria-label={ask.title} bind:this={list}>
				{#each found as command, i (command)}
					<!-- svelte-ignore a11y_click_events_have_key_events (the field above has the keys) -->
					<div id="found-{i}" class="row" class:at={i === at} role="option" tabindex="-1" aria-selected={i === at} onpointermove={() => (at = i)} onclick={() => choose(command)}>
						<span>{command.label}</span><span class="hint">{command.hint ?? ''}</span>
					</div>
				{:else}
					<div class="row hint">Nothing by that name</div>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.cover {
		position: fixed;
		inset: 0;
		z-index: 60;
		display: grid;
		justify-items: center;
		align-items: start;
		padding: 12vh 1rem 1rem;
	}
	.ask {
		width: min(27rem, 100%);
		max-height: 66vh;
		display: flex;
		flex-direction: column;
		line-height: 1.2;
	}
	.head {
		padding: 0 0.6rem;
		color: #000;
		background: var(--bar);
		font-weight: 600;
	}
	.line {
		display: flex;
		gap: 0.5rem;
		padding: 0.3rem 0.6rem;
		color: #fff;
	}
	input {
		flex: 1;
		min-width: 0;
		border: 0;
		outline: 0;
		padding: 0;
		background: transparent;
		color: #fff;
		font: inherit;
		line-height: 1.2;
	}
	.found {
		min-height: 0;
		overflow-y: auto;
		border-top: 1px solid #5a5a5a;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.05rem 0.6rem;
		cursor: pointer;
	}
	.row > span:first-child {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
	}
	.hint {
		color: #888;
		white-space: nowrap;
	}
	.at,
	.at .hint {
		color: #000;
		background: var(--bar);
		font-weight: 600;
	}
</style>
