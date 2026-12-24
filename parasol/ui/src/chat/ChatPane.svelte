<!--
  A whole chat: the log of turns over the composer, filling its parent. The pane owns the
  scrolling:

  - `follow="question"` (an LLM chat): when `asked` changes (the user sent something), the newest
    turn eases to the top of the log, with room under it for the answer, and the view doesn't
    chase the answer as it streams. A jump button above the composer shows while the answer runs
    on below the log.
  - `follow="end"` (people chatting): the log stays at the newest message while you are at the
    end; scroll up to read back and it stays put, with the jump button to come back.

  The log scrolls at the pane's own edge, so its scrollbar is at the window's side, not beside the
  text; the turns keep to a reading width (`measure`) centred in it. The composer floats over the
  log's foot on the same centre line, a little wider than the turns (`overhang` each side), and the
  log fades out behind it instead of stopping at a hard line.

  `scrollbarGutter="both"` keeps the scrollbar's room on both sides of the log (CSS
  `scrollbar-gutter: stable both-edges`), so turns that fill the log's width (a support thread's
  hover boxes) have the same room on the left as on the right; the composer then lines up with
  the turns' edges.

  Opened on a chat, its end shows. Each turn is a ChatTurn (or any element with `data-chat-turn`);
  `empty` draws instead of the turns when there are none (`isEmpty`).

    <ChatPane asked={asked} isEmpty={!turns.length}>
      {#snippet empty()}<EmptyState … /><ChatStarters … />{/snippet}
      {#each turns as t (t.id)}<ChatTurn>…</ChatTurn>{/each}
      {#snippet composer()}<ChatComposer … />{/snippet}
    </ChatPane>
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte'
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from '../desktop/shellTooltip.svelte'
	import { motionReduced } from '../motion/reduced'

	let {
		follow = 'question',
		asked = 0,
		isEmpty = false,
		jumpLabel = 'Jump to the end',
		label = 'Chat',
		measure = '48rem',
		overhang = 'var(--parasol-space-4)',
		scrollbarGutter = 'end',
		class: cls = '',
		children,
		empty,
		composer,
	}: {
		/** How the log scrolls: `question` brings the newest turn to the top when asked (an LLM chat); `end` stays at the newest message while you're at the end (people chatting). Default: 'question'. */
		follow?: 'question' | 'end'
		/** Changes each time the user sends (a counter, or the new turn's id). */
		asked?: unknown
		/** No turns yet: `empty` shows. */
		isEmpty?: boolean
		/** The jump button's accessible name and tooltip. Default: 'Jump to the end'. */
		jumpLabel?: string
		/** The log's accessible name. */
		label?: string
		/** The widest the turns and the composer get (a CSS length); `none` for the pane's full width. */
		measure?: string
		/** How far the composer reaches past the turns on each side (a CSS length). */
		overhang?: string
		/** Where the log keeps room for its scrollbar: at its end only, or on both sides so the turns sit evenly. */
		scrollbarGutter?: 'end' | 'both'
		/** Classes added to the pane. */
		class?: string
		/** The turns (ChatTurn, or any element with `data-chat-turn`). */
		children?: Snippet
		/** Drawn in place of the turns while `isEmpty` (an EmptyState, ChatStarters). */
		empty?: Snippet
		/** The composer (ChatComposer), floating over the foot of the log. */
		composer?: Snippet
	} = $props()

	let log = $state<HTMLDivElement | null>(null)
	let row = $state<HTMLDivElement | null>(null)
	/** The log's scrollbar width (0 for overlay scrollbars): the composer leaves it clear, so both share a centre. */
	let gutter = $state(0)
	/** How tall the floating composer row is: the log's foot it covers. */
	let covered = $state(0)
	/** The log's height that isn't under the composer. */
	const visible = () => (log ? log.clientHeight - covered : 0)
	let showJump = $state(false)
	/** In `end` mode: the reader is at the end, so new messages keep it there. */
	let atEnd = true

	const lastTurnEnd = () => {
		const turns = log?.querySelectorAll<HTMLElement>('[data-chat-turn]')
		const last = turns?.[turns.length - 1]
		return last ? last.offsetTop + last.offsetHeight - parseFloat(getComputedStyle(last).paddingBottom || '0') : 0
	}

	/** The newest content runs on below the log: the jump button shows. Call it after content changes. */
	export function update() {
		const el = log
		if (el && !isEmpty && follow === 'end' && atEnd) el.scrollTop = el.scrollHeight
		locate()
	}

	/** Only reads where the log is: the jump button shows when the newest content runs on below it. */
	function locate() {
		const el = log
		if (!el || isEmpty) {
			showJump = false
			return
		}
		if (follow === 'end') showJump = el.scrollHeight - el.scrollTop - el.clientHeight > 24
		else showJump = lastTurnEnd() - el.scrollTop > visible() + 4
	}

	let frame = 0
	function easeTo(top: number) {
		const el = log
		if (!el) return
		cancelAnimationFrame(frame)
		if (motionReduced()) {
			el.scrollTop = top
			return
		}
		const from = el.scrollTop
		const start = performance.now()
		const step = (now: number) => {
			const t = Math.min(1, (now - start) / 420)
			el.scrollTop = from + (top - from) * (1 - Math.pow(1 - t, 3))
			if (t < 1) frame = requestAnimationFrame(step)
			else update()
		}
		frame = requestAnimationFrame(step)
	}

	/** Scrolls to the newest content. */
	export function scrollToEnd() {
		const el = log
		if (!el) return
		atEnd = true
		if (follow === 'end') easeTo(el.scrollHeight - el.clientHeight)
		else easeTo(Math.max(0, lastTurnEnd() - visible() + 12))
	}

	// Scrolling only notes where the reader is. It never moves the log itself: snapping back to the end
	// here pulled a reader who scrolled up a little (a trackpad's first steps) straight back down.
	function onscroll() {
		const el = log
		if (!el) return
		atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 24
		locate()
	}

	/** The reader scrolls while the log is easing to the end: their scroll wins. */
	function interrupt() {
		cancelAnimationFrame(frame)
	}

	// The user sent something: the newest turn eases to the top (question), or the log to its end.
	let seen = untrack(() => asked)
	$effect(() => {
		const now = asked
		if (now === seen) return
		seen = now
		void tick().then(() => {
			const turns = log?.querySelectorAll<HTMLElement>('[data-chat-turn]')
			const turn = turns?.[turns.length - 1]
			if (follow === 'question' && turn && log) easeTo(turn.offsetTop - 6)
			else scrollToEnd()
		})
	})

	// Opened on a chat: its end shows. Content that changes (an answer streaming, a new message) keeps the jump button current.
	$effect(() => {
		const el = log
		if (!el) return
		untrack(() => {
			if (!isEmpty) el.scrollTop = el.scrollHeight
		})
		const watch = new MutationObserver(() => update())
		watch.observe(el, { childList: true, subtree: true, characterData: true })
		const resize = new ResizeObserver(() => {
			gutter = el.offsetWidth - el.clientWidth
			covered = row?.offsetHeight ?? 0
			update()
		})
		resize.observe(el)
		if (row) resize.observe(row)
		return () => {
			watch.disconnect()
			resize.disconnect()
			cancelAnimationFrame(frame)
		}
	})

	$effect(() => {
		void isEmpty
		void tick().then(update)
	})
</script>

<div
	class="chat-pane {cls}"
	style:--chat-measure={measure}
	style:--chat-overhang={overhang}
	style:--chat-gutter="{gutter}px"
	style:--chat-covered="{covered}px"
	data-follow={follow}
	data-gutter={scrollbarGutter}
	data-chat-pane="">
	<div
		class="chat-log"
		bind:this={log}
		{onscroll}
		onwheel={interrupt}
		ontouchstart={interrupt}
		role="log"
		aria-label={label}
		tabindex="-1"
		data-chat-log="">
		{#if isEmpty}
			<div
				class="chat-empty"
				data-chat-empty="">
				{@render empty?.()}
			</div>
		{:else}
			{@render children?.()}
		{/if}
	</div>
	{#if composer}
		<div
			class="chat-composer-row"
			bind:this={row}>
			<div class="chat-composer-fit">
			{#if showJump}
				<Button
					variant="outline"
					size="icon-sm"
					class="chat-jump shadow-parasol-sm"
					aria-label={jumpLabel}
					data-chat-jump=""
					{@attach shellTooltip(jumpLabel)}
					onclick={scrollToEnd}>
					<ParasolIcon name="lucide:arrow-down" />
				</Button>
			{/if}
			{@render composer()}
			</div>
		</div>
	{/if}
</div>

<style>
	.chat-pane {
		--chat-pad: var(--parasol-page-pad);
		--chat-fade: calc(2 * var(--parasol-section-gap));
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		min-height: 0;
		background: var(--background);
		color: var(--foreground);
	}
	.chat-pane[data-follow='end'] {
		--chat-pad: 0px;
	}
	/* Spacing roles (rule 36): the log sits a page pad from the pane's sides, turns a section gap apart.
	   Its foot clears the floating composer and the fade above it, so the last turn can scroll fully
	   clear of both. The gutter is kept, so a scrollbar coming and going
	   never shifts the text. */
	.chat-log {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		overflow-anchor: none;
		scrollbar-gutter: stable;
		padding: var(--parasol-gap) var(--chat-pad) calc(var(--chat-covered) + var(--chat-fade));
		outline: none; /* focus-ok: tabindex -1 only so a click in the log keeps keys; it never takes Tab */
	}
	/* The reading width: each turn (and the empty state) is centred in the full-width log. */
	.chat-log > :global(*) {
		max-width: var(--chat-measure);
		margin-inline: auto;
	}
	/* Room under the newest turn, so it can sit at the top of the log while its answer comes. */
	.chat-pane[data-follow='question'] .chat-log > :global([data-chat-turn]:last-of-type) {
		min-height: calc(100% - var(--parasol-gap));
	}
	.chat-empty {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-section-gap);
		padding-top: var(--parasol-inset);
	}
	/* An EmptyState here sits in the log's padding, in line with the starters under it. */
	.chat-empty > :global(.parasol-empty) {
		flex: none;
		padding: 0;
	}
	/* The composer floats over the log's foot, spanning the log but not its scrollbar, so its centre
	   is the turns' centre. It reaches `overhang` past the turns on each side, and never closer than
	   a gap to the pane's sides. */
	.chat-composer-row {
		position: absolute;
		bottom: 0;
		inset-inline-start: 0;
		inset-inline-end: var(--chat-gutter);
		box-sizing: border-box;
		padding: var(--parasol-gap) max(var(--parasol-gap), calc(var(--chat-pad) - var(--chat-overhang)));
		pointer-events: none;
	}
	/* The log fades out behind the composer: clear at the top, the pane's face by the composer's top
	   edge, eased so the fade has no visible start line. */
	.chat-composer-row::before {
		content: '';
		position: absolute;
		inset: calc(-1 * var(--chat-fade)) 0 0;
		background: linear-gradient(
			to bottom,
			transparent,
			color-mix(in srgb, var(--background) 35%, transparent) calc(var(--chat-fade) * 0.4),
			color-mix(in srgb, var(--background) 80%, transparent) calc(var(--chat-fade) * 0.75),
			var(--background) calc(var(--chat-fade) + var(--parasol-gap))
		);
	}
	/* Room on both sides: the gutter measured is both sides' together. The composer spans the pane
	   and keeps half of it each side, so its edges meet the turns' edges. */
	.chat-pane[data-gutter='both'] .chat-log {
		scrollbar-gutter: stable both-edges;
	}
	.chat-pane[data-gutter='both'] .chat-composer-row {
		inset-inline-end: 0;
		padding-inline: max(var(--parasol-gap), calc(var(--chat-gutter) / 2 + max(0px, var(--chat-pad) - var(--chat-overhang))));
	}
	.chat-composer-fit {
		position: relative;
		/* With measure="none" the calc is invalid, so max-width falls back to none: full width. */
		max-width: calc(var(--chat-measure) + 2 * var(--chat-overhang));
		min-width: 0;
		margin-inline: auto;
		pointer-events: auto;
	}
	/* Just above the composer, however tall it is. */
	.chat-composer-fit :global(.chat-jump) {
		position: absolute;
		left: 50%;
		bottom: calc(100% + 8px);
		transform: translateX(-50%);
	}
</style>
