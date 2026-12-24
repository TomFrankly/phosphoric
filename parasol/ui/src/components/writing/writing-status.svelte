<!--
  The status bar under a page: the word count ("12 of 1,234 words" while text is
  selected), the reading time at a reading speed ("~8:13 at 150 wpm"; a press opens Reading speed,
  80 to 400 wpm), and the page's length target with a dot that is green within 10%, yellow within
  25% and red beyond ("Target 1,200 words · 150 under"). It never goes onto a second line: below
  520px wide the target hides, below 430px the reading time too.

    <PageEditor {doc} {onchange} onwords={(c) => (count = c)} />
    <WritingStatus words={count.words} selected={count.selected} bind:wpm target={{ words: 1200 }} ontarget={editTarget} />

  `words` and `selected` come from @parasolui/editor's word count (PageEditor `onwords`, or
  `onWordCount(view, fn)`), which never reads the whole page on a keystroke. `target` is
  `{ words }` or `{ seconds }` (a script's running time, against the reading time); without it and
  without `ontarget` there is no target. `ontarget` makes the target a button (Set target… when
  there is none) that opens wherever the app keeps it. `speedNames` puts a name beside a speed in
  the menu ({ 80: 'Treebeard' }).

  `timer` (a createWritingTimer store) puts the writing timer at the end of the line (StatusTimer):
  none without it. With a timer the target hides below 640px, the reading time below 540px and
  Start's label below 400px.

  It has a line along its top and is --parasol-footer-h tall (border included), the height of a
  table's summary row, so a list beside a page lines up with it.
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import { hueVar } from '../../css-value'
	import { Button } from '../button'
	import * as DropdownMenu from '../dropdown-menu'
	import { shellTooltip } from '../../desktop'
	import StatusTimer from './status-timer.svelte'
	import type { WritingTimer } from './timer.svelte'
	import { READING_SPEED, READING_SPEEDS, readingSpeed, readingText, targetStatus, wordsText, type LengthTarget } from './status'

	let {
		words,
		selected = 0,
		wpm = $bindable(READING_SPEED),
		readingTime = true,
		speedNames = {},
		target = null,
		ontarget,
		timer,
		class: className = '',
	}: {
		/** Words in the page. */
		words: number
		/** Words selected; 0 for none. */
		selected?: number
		/** The reading speed, in words a minute (80 to 400 in steps of 20). */
		wpm?: number
		/** Show the reading time. */
		readingTime?: boolean
		/** A name shown beside a speed in the Reading speed menu. */
		speedNames?: Partial<Record<number, string>>
		/** The page's length target: `{ words }` or `{ seconds }` of reading time. */
		target?: LengthTarget | null
		/** Makes the target a button (Set target… without one). */
		ontarget?: () => void
		/** The writing timer, shown at the end of the line. None by default. */
		timer?: WritingTimer
		/** Classes added to the status bar. */
		class?: string
	} = $props()

	const speed = $derived(readingSpeed(wpm))
	const status = $derived(targetStatus(words, speed, target))
	// A speed between the steps (the default 150) is in the menu too, ticked.
	const speeds = $derived(READING_SPEEDS.includes(speed) ? READING_SPEEDS : [...READING_SPEEDS, speed].sort((a, b) => a - b))
</script>

<div class="parasol-writing-status text-label {className}" data-testid="writing-status">
	<div class="parasol-writing-status-row h-6" class:has-timer={!!timer}>
		<span class="parasol-writing-status-words" data-testid="writing-status-words">{wordsText(words, selected)}</span>
		{#if readingTime}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="ghost" size="xs" class="parasol-writing-status-reading font-normal text-muted-foreground" data-testid="writing-status-reading" {@attach shellTooltip({ text: 'Reading speed' })}>
							{readingText(words, speed)}
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start" class="min-w-52">
					<DropdownMenu.Label>Reading speed</DropdownMenu.Label>
					<DropdownMenu.RadioGroup value={String(speed)} onValueChange={(v) => (wpm = Number(v))}>
						{#each speeds as s (s)}
							<DropdownMenu.RadioItem value={String(s)} data-testid="reading-speed-{s}">
								{s} wpm
								{#if speedNames[s]}<span class="ml-auto text-subtle-foreground">{speedNames[s]}</span>{/if}
							</DropdownMenu.RadioItem>
						{/each}
					</DropdownMenu.RadioGroup>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
		{#if status || ontarget}
			{#snippet targetBody()}
				{#if status}
					<span class="parasol-writing-status-dot" style:background={hueVar(status.tone)} data-tone={status.tone} aria-hidden="true"></span>
					<span class="truncate">{status.text}</span>
				{:else}
					<ParasolIcon name="lucide:target" class="size-3.5" />
					<span>Set target…</span>
				{/if}
			{/snippet}
			{#if ontarget}
				<Button variant="ghost" size="xs" class="parasol-writing-status-target min-w-0 font-normal text-muted-foreground" onclick={ontarget} data-testid="writing-status-target" {@attach shellTooltip({ text: status ? 'Change the target' : 'Set a length target' })}>
					{@render targetBody()}
				</Button>
			{:else}
				<span class="parasol-writing-status-target inline-flex min-w-0 items-center gap-1.5 px-2" data-testid="writing-status-target">{@render targetBody()}</span>
			{/if}
		{/if}
		{#if timer}
			<StatusTimer {timer} class="parasol-writing-status-timer" />
		{/if}
	</div>
</div>

<style>
	/* The bar's own width decides what shows, so it never wraps (at 520 and 430). */
	/* A line along its top, and the same height as a table's summary row
	   (--parasol-footer-h, border included), so a list beside a page lines up with it. */
	.parasol-writing-status {
		container: parasol-writing-status / inline-size;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		height: var(--parasol-footer-h);
		border-top: 1px solid var(--border-subtle);
		color: var(--muted-foreground);
	}
	.parasol-writing-status-row {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
	}
	.parasol-writing-status-words {
		padding-inline: var(--parasol-space-2);
		font-variant-numeric: tabular-nums;
	}
	.parasol-writing-status-dot {
		width: 0.5rem;
		height: 0.5rem;
		flex: none;
		border-radius: 9999px;
	}
	@container parasol-writing-status (max-width: 519.98px) {
		:global(.parasol-writing-status-target) {
			display: none;
		}
	}
	:global(.parasol-writing-status-timer) {
		margin-left: auto;
	}
	/* The timer needs room too: the target and reading time go sooner, then Start's label. */
	@container parasol-writing-status (max-width: 639.98px) {
		.has-timer :global(.parasol-writing-status-target) {
			display: none;
		}
	}
	@container parasol-writing-status (max-width: 539.98px) {
		.has-timer :global(.parasol-writing-status-reading) {
			display: none;
		}
	}
	@container parasol-writing-status (max-width: 399.98px) {
		.has-timer :global(.parasol-status-timer-label) {
			display: none;
		}
	}
	@container parasol-writing-status (max-width: 429.98px) {
		:global(.parasol-writing-status-reading) {
			display: none;
		}
	}
</style>
