<script lang="ts">
	/** A status bar that hides with edgeBar, for edgeBar.test.ts. */
	import { edgeBar } from './edgeBar'

	let { hidden = false, edge = 'bottom' }: { hidden?: boolean; edge?: 'top' | 'bottom' } = $props()
</script>

<footer data-testid="bar" {@attach edgeBar({ hidden, edge })}><button>Synced</button></footer>
