<script lang="ts">
	import * as Popover from './index'
	import { focusableAround } from '../../restore-focus'
	let { open = false, opener = true }: { open?: boolean; opener?: boolean } = $props()
	let button = $state<HTMLElement | null>(null)
	let home: HTMLElement | null = null
	$effect(() => {
		if (open) home = focusableAround(button)
	})
</script>

<div tabindex="-1" data-testid="page">
	{#if opener}<button bind:this={button} data-testid="opener">Add cover</button>{/if}
	<Popover.Root {open}>
		<Popover.Content customAnchor={button} focusFallback={() => home}>
			<button data-testid="pick">Pick</button>
		</Popover.Content>
	</Popover.Root>
</div>
<a href="#top">First link</a>
