<!--
  The writing timer floating in the window's bottom-right corner while Focus mode hides the status
  line: the countdown with Pause (Resume) and Stop, only while a session is running or
  paused. In Paper mode it is frosted (40% of the page colour, blurred) so it reads over the desk.

    <FloatingTimer {timer} paper={pageIsPaper} offset={detailsOpen ? detailsWidth : 0} hidden={statusBarShown} />

  `shown` defaults to writingModes.focus (and the Focus Mode setting Show timer). `hidden` is for while the app shows its status line
  anyway (the bottom edge revealed it); `offset` moves it left by a pane on the right (px);
  `onreveal` runs when the pointer comes onto it, for an app that brings its status line back
  then. It slides in and out on the motion tokens, and only fades under reduced motion.
-->
<script lang="ts">
	import { fly } from 'svelte/transition'
	import { motionReduced } from '../../motion/reduced'
	import TimerControls from './timer-controls.svelte'
	import { writingModes, writingSetting } from './setting.svelte'
	import type { WritingTimer } from './timer.svelte'

	let {
		timer,
		shown,
		paper = false,
		hidden = false,
		offset = 0,
		onreveal,
		class: className = '',
		'data-testid': testid = 'floating-timer',
	}: {
		/** The writing timer (createWritingTimer) it shows and controls. */
		timer: WritingTimer
		/** Show it (Focus mode is on): writingModes.focus unless given. */
		shown?: boolean
		/** The page is in Paper mode: the frosted look. */
		paper?: boolean
		/** Hide it for now (the status line is showing). */
		hidden?: boolean
		/** Pixels to move it left, for a pane along the right edge. */
		offset?: number
		/** The pointer came onto it. */
		onreveal?: () => void
		/** Classes added to the timer's box. */
		class?: string
		/** Test id on the timer's box; its buttons get it with a suffix. Default: 'floating-timer'. */
		'data-testid'?: string
	} = $props()

	const on = $derived((shown ?? (writingModes.focus && writingSetting.focus.timer)) && !hidden && timer.state !== 'idle')
	const motion = () => (motionReduced() ? { y: 0, duration: 0 } : { y: 6, duration: 200 })
</script>

{#if on}
	<div
		class="parasol-floating-timer text-label {className}"
		class:paper
		style:--parasol-floating-timer-offset="{offset}px"
		role="group"
		aria-label="Timer"
		data-testid={testid}
		onpointerenter={() => onreveal?.()}
		transition:fly|local={motion()}
	>
		<TimerControls {timer} {testid} />
	</div>
{/if}

<style>
	.parasol-floating-timer {
		position: fixed;
		right: calc(var(--parasol-space-4) + var(--parasol-floating-timer-offset, 0px));
		bottom: var(--parasol-space-3);
		z-index: 40;
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
		min-height: 28px;
		padding: var(--parasol-space-0-5) var(--parasol-space-1) var(--parasol-space-0-5) var(--parasol-space-2);
		border-radius: var(--radius-lg);
		background: var(--background);
	}
	.parasol-floating-timer.paper {
		background: color-mix(in srgb, var(--background) 40%, transparent);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
