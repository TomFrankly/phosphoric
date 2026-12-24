<!--
  The writing timer in a status line: idle, a Timer button with the length ("25:00")
  that opens the dial, and Start; running, the countdown with Pause (Resume when paused) and
  Stop. It asks "Pick up where you left off?" after a reload paused a session (TimerPrompt).

    const timer = createWritingTimer({ storageKey: 'app:timer', onfinish: logSession })
    <StatusTimer {timer} />

  WritingStatus shows one when given `timer`. Start's label goes in a narrow status line (the
  icon stays, with its tooltip).
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import { Button } from '../button'
	import * as Popover from '../popover'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import TimerDial from './timer-dial.svelte'
	import TimerControls from './timer-controls.svelte'
	import TimerPrompt from './timer-prompt.svelte'
	import { formatDuration } from './status'
	import type { WritingTimer } from './timer.svelte'

	let {
		timer,
		class: className = '',
		'data-testid': testid = 'status-timer',
	}: {
		/** The writing timer (createWritingTimer) it shows and controls. */
		timer: WritingTimer
		/** Classes added to the timer's element. */
		class?: string
		/** Test id on the timer's element; its parts get it with a suffix (`-start`, `-dial`). Default: 'status-timer'. */
		'data-testid'?: string
	} = $props()

	let open = $state(false)
	let content = $state<HTMLElement | null>(null)
	// The dial edits a copy; only Start keeps it (Cancel, Escape and a click away drop it).
	let draft = $state(1500)
	$effect(() => {
		if (open) draft = timer.duration
	})

	function start(seconds: number) {
		open = false
		timer.start(seconds)
	}
</script>

<span class="parasol-status-timer {className}" data-testid={testid}>
	{#if timer.state === 'idle'}
		<Popover.Root bind:open>
			<Popover.Trigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="xs" class="font-normal text-muted-foreground" aria-label="Timer, {formatDuration(timer.duration)}" data-testid="{testid}-length" {@attach shellTooltip({ text: 'Set timer' })}>
						<ParasolIcon name="lucide:timer" />
						<span class="parasol-status-timer-time">{formatDuration(timer.duration)}</span>
					</Button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content
				bind:ref={content}
				side="top"
				align="end"
				class="w-auto p-4"
				data-testid="{testid}-popup"
				onOpenAutoFocus={(e) => {
					// Start first: Enter starts at once.
					e.preventDefault()
					content?.querySelector<HTMLElement>('[data-testid$="-start"]')?.focus()
				}}
			>
				<TimerDial
					bind:seconds={draft}
					bind:sound={() => (timer.hasSounds ? timer.sound : undefined), (on) => on !== undefined && timer.setSound(on)}
					onstart={start}
					oncancel={() => (open = false)}
					data-testid="{testid}-dial"
				/>
			</Popover.Content>
		</Popover.Root>
		<Button variant="ghost" size="xs" class="font-normal text-muted-foreground" aria-label="Start" data-testid="{testid}-start" {@attach shellTooltip({ text: 'Start' })} onclick={() => timer.start()}>
			<ParasolIcon name="lucide:play" />
			<span class="parasol-status-timer-label">Start</span>
		</Button>
	{:else}
		<TimerControls {timer} {testid} />
	{/if}
</span>
<TimerPrompt {timer} />

<style>
	.parasol-status-timer {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-0-5);
		white-space: nowrap;
	}
	.parasol-status-timer-time {
		font-variant-numeric: tabular-nums;
	}
</style>
