/**
 * Parasol UI: what a dialog holding unsaved text (Root's `unsaved`) does about the ways out that
 * aren't the dialog's own. Closing or reloading the tab asks first, here. The browser's Back goes
 * through the dialog's own history entry (../../back-layer.svelte.ts), which `dirty` turns on: one
 * list for both, so Back always goes to what's on top, and what refuses to close stays.
 */
import { untrack } from 'svelte'

/** Call while a Root mounts. `unsaved`: it's open with something to lose. Returns the same, kept up to date as the person types. */
export function guardUnsaved(unsaved: () => boolean): () => boolean {
	// Again on typing, for an `unsaved` that reads the field itself and not the app's state.
	let typed = $state(0)
	const dirty = $derived(typed >= 0 && unsaved())
	$effect(() => {
		const again = () => typed++
		window.addEventListener('input', again)
		return () => window.removeEventListener('input', again)
	})
	$effect(() => {
		if (!dirty) return
		return untrack(() => {
			const leave = (e: Event) => e.preventDefault()
			window.addEventListener('beforeunload', leave)
			return () => window.removeEventListener('beforeunload', leave)
		})
	})
	return () => dirty
}
