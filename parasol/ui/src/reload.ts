/**
 * The one way the kit reloads the page: what isn't saved is saved first. `offline.start({ beforeReload })` gives the app's
 * save, or `beforeReload(run)` in an app without the offline copy. Every Reload the kit offers waits for it: a new version's,
 * and one for code a deploy removed. If a save fails the page stays, and a toast says so with Retry.
 *
 *   onMount(() => beforeReload(() => tasks.flush()))   // `tasks`: persistSource's
 *   <Button onclick={() => reloadPage({ toaster })}>Reload</Button>
 */
import type { ToastInput } from './components/toast/toast-store.svelte'

const saves = new Set<() => unknown>()

/** Runs `save` before each reload the kit offers. If it throws or rejects, the page isn't reloaded. Returns a function that takes it off, for onMount's cleanup. */
export function beforeReload(save: () => unknown): () => void {
	const mine = () => save()
	saves.add(mine)
	return () => void saves.delete(mine)
}

/** Runs what `beforeReload` was given, and settles once it's all saved. */
export async function saveForReload(): Promise<void> {
	await Promise.all([...saves].map((save) => save()))
}

/** What a failure whose file a deploy removed says after "… didn't load.": why, and what a reload does to what isn't saved. */
export const reloadSays = (): string => `The app was updated. Reload the page to get it${saves.size ? '; your changes are saved first.' : "; changes that aren't saved yet will be lost."}`

/** The toast for a save that failed, so the page wasn't reloaded. */
const TOAST = 'parasol-reload-failed'

export type ReloadPageOptions = {
	/** Says so when a save fails and the page stays, with Retry. Without one it's only logged. */
	toaster?: { show(input: ToastInput): string } | null
	/** What reloads the page (tests). */
	reload?: () => void
}

/** Saves, then reloads the page. Resolves false, with the page as it was, when a save failed. */
export async function reloadPage(options: ReloadPageOptions = {}): Promise<boolean> {
	try {
		await saveForReload()
	} catch (error) {
		console.error('Not reloaded: beforeReload failed.', error)
		options.toaster?.show({ id: TOAST, status: 'error', title: 'Couldn’t save your changes', description: 'The page reloads once they’re saved.', duration: Infinity, action: { label: 'Retry', onClick: () => void reloadPage(options) } })
		return false
	}
	;(options.reload ?? (() => location.reload()))()
	return true
}
