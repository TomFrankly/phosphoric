<!--
  Exit Focus Mode: the button an app puts in its page's top bar, just left of ⋯, so someone who
  brings the bar back in Focus mode can see how to leave it. A ghost icon button with
  the Focus icon, "Exit Focus Mode" and its shortcut as the tooltip. It fades in and out with the
  mode and takes no room while Focus is off. Only Focus gets one: Paper and Hemingway leave the bar
  in place, so ⋯ is always there to turn them off.

    <FocusExitButton shortcut="mod+shift+m" />

  `onclick` is for an app that does more on leaving Focus (its own sidebar, full screen); without
  it the button turns writingModes.focus off. `shown` is for an app that keeps Focus elsewhere.
-->
<script lang="ts">
	import { fade } from 'svelte/transition'
	import ParasolIcon from '../../icon.svelte'
	import { Button } from '../button'
	import { bindingKeys } from '../../actions'
	import { isMacOs } from '../../shortcut-keys'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { motionReduced } from '../../motion/reduced'
	import { writingModes } from './setting.svelte'

	let {
		shown,
		shortcut,
		onclick,
		'data-testid': testid = 'focus-exit',
	}: {
		/** Show the button: Focus mode is on (writingModes.focus unless given). */
		shown?: boolean
		/** Focus mode's shortcut, as the app binds it ("mod+shift+m"), shown in the tooltip. */
		shortcut?: string
		/** Leaves Focus mode; without it, writingModes.focus is turned off. */
		onclick?: () => void
		/** Test id on the button. Default: 'focus-exit'. */
		'data-testid'?: string
	} = $props()

	const on = $derived(shown ?? writingModes.focus)
	const keys = $derived(shortcut ? bindingKeys(shortcut, isMacOs()) : undefined)
	const fadeMs = () => (motionReduced() ? 0 : 150)
</script>

{#if on}
	<span class="parasol-focus-exit" transition:fade|local={{ duration: fadeMs() }}>
		<Button variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="Exit Focus Mode" data-testid={testid} {@attach shellTooltip({ text: 'Exit Focus Mode', keys })} onclick={() => (onclick ? onclick() : (writingModes.focus = false))}>
			<ParasolIcon name="lucide:focus" class="size-4" />
		</Button>
	</span>
{/if}

<style>
	.parasol-focus-exit {
		display: flex;
		flex: none;
	}
</style>
