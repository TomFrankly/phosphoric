<script lang="ts">
	/** Binds the Teleprompter's settings and reports each change, for teleprompter.test.ts. */
	import { Teleprompter, type TeleprompterSettings } from './index'

	let { initial, onsettings }: { initial: TeleprompterSettings; onsettings: (s: TeleprompterSettings) => void } = $props()
	// svelte-ignore state_referenced_locally
	let settings = $state(initial)
	$effect(() => onsettings($state.snapshot(settings)))
</script>

<Teleprompter open content="<p>Hello</p>" bind:settings />
