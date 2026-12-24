<!--
  The question after a reload paused a session: the dial, read-only, with the time
  that was left, "Pick up where you left off?", and Continue (↵) or Stop. Escape closes it and
  leaves the session paused, to resume from the status line. It opens on its own while
  `timer.interrupted` is set; StatusTimer includes it, so an app only places it itself when it
  shows the timer some other way.

    <TimerPrompt {timer} />
-->
<script lang="ts">
	import * as Dialog from '../dialog'
	import { Button } from '../button'
	import TimerDial from './timer-dial.svelte'
	import { formatDuration } from './status'
	import type { WritingTimer } from './timer.svelte'

	let {
		timer,
	}: {
		/** The writing timer: the prompt opens while `timer.interrupted` is set. */
		timer: WritingTimer
	} = $props()
	const open = $derived(timer.interrupted && timer.state === 'paused')
</script>

<Dialog.Root {open} onOpenChange={(o) => !o && (timer.interrupted = false)}>
	<Dialog.Content class="sm:max-w-xs" showCloseButton={false} data-testid="timer-prompt">
		<Dialog.Header>
			<Dialog.Title>Pick up where you left off?</Dialog.Title>
			<Dialog.Description>Your session was interrupted with {formatDuration(timer.remaining)} left.</Dialog.Description>
		</Dialog.Header>
		<TimerDial seconds={timer.remaining} readonly label="Time left" data-testid="timer-prompt-dial" />
		<Dialog.Footer>
			<Button variant="outline" onclick={() => timer.stop()} data-testid="timer-prompt-stop">Stop</Button>
			<Dialog.Action onclick={() => timer.resume()} data-testid="timer-prompt-continue">Continue</Dialog.Action>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
