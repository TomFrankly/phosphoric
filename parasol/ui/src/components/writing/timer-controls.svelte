<!--
  A running or paused timer's countdown with Pause (Resume) and Stop: the part StatusTimer and
  FloatingTimer share. Not exported.
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import { Button } from '../button'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { formatDuration } from './status'
	import type { WritingTimer } from './timer.svelte'

	let { timer, testid }: { timer: WritingTimer; testid: string } = $props()
	const running = $derived(timer.state === 'running')
</script>

<span class="parasol-timer-countdown" class:paused={!running} role="timer" aria-label="Time left" data-testid="{testid}-countdown">{formatDuration(timer.remaining)}</span>
{#if running}
	<Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label="Pause" data-testid="{testid}-pause" {@attach shellTooltip({ text: 'Pause' })} onclick={() => timer.pause()}>
		<ParasolIcon name="lucide:pause" />
	</Button>
{:else}
	<Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label="Resume" data-testid="{testid}-resume" {@attach shellTooltip({ text: 'Resume' })} onclick={() => timer.resume()}>
		<ParasolIcon name="lucide:play" />
	</Button>
{/if}
<Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label="Stop" data-testid="{testid}-stop" {@attach shellTooltip({ text: 'Stop' })} onclick={() => timer.stop()}>
	<ParasolIcon name="lucide:square" />
</Button>

<style>
	.parasol-timer-countdown {
		padding-inline: var(--parasol-space-1);
		font-variant-numeric: tabular-nums;
		color: var(--foreground);
	}
	.parasol-timer-countdown.paused {
		color: var(--muted-foreground);
	}
</style>
