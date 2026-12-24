<!-- Reads its DesktopShell's stack through shellStack, for stack.test.ts. -->
<script lang="ts">
	import { shellStack } from './sidebar-link.svelte'

	const stack = shellStack()
</script>

<p data-testid="probe">{stack.narrow ? 'narrow' : 'wide'} {stack.pushed ? 'page' : 'home'}</p>
<button type="button" data-testid="probe-back" onclick={() => stack.back()}>Done</button>
