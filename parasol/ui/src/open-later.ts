/**
 * Opens something whose code loads the first time it's wanted (an app's Settings dialog, a panel):
 * at once when the code is in, else once it arrives. If it doesn't come, a toast says so with Try
 * again, which fetches it anew and then opens it, or Reload when a new deploy removed the file
 * (the same toast ViewHost shows for its own menus and dialogs). One toast per code, however often
 * it's asked for while that toast shows. Reload saves first (reload.ts).
 *
 *   const settings = lazy(() => import('./Settings.svelte'), 'Settings', { pick: (m) => m.default })
 *   <SidebarItem label="Settings" prefetch={settings.preload} onclick={() => openLater(settings, () => (open = true), { toaster })} />
 *   {#if settings.current}<settings.current bind:open />{/if}
 */
import type { ToasterStore } from './components/toast'
import type { Lazy } from './lazy.svelte'
import { reloadPage, reloadSays } from './reload'

export type OpenLaterOptions = {
	/** Where the toast goes when the code didn't load. Without one, the failure is only logged. */
	toaster?: ToasterStore | null
}

/** Code whose failure a toast is showing, so a second ask doesn't stack another. */
const failing = new WeakSet<Lazy<unknown>>()

/** Runs `open` once `code` is loaded (at once if it is); resolves true when it opened. */
export function openLater<T>(code: Lazy<T>, open: (loaded: T) => void, { toaster }: OpenLaterOptions = {}): Promise<boolean> {
	if (code.current !== undefined) {
		open(code.current)
		return Promise.resolve(true)
	}
	return code.load().then(
		(loaded) => (open(loaded), true),
		(err) => {
			if (!toaster) console.error(`${code.name} didn't load`, err)
			else if (!failing.has(code)) {
				failing.add(code)
				const done = () => failing.delete(code)
				toaster.error(`${code.name} didn't load`, {
					description: code.reload ? reloadSays() : undefined,
					action: code.reload ? { label: 'Reload', onClick: () => void reloadPage({ toaster }) } : { label: 'Try again', onClick: () => void (done(), openLater(code, open, { toaster })) },
					onDismiss: done,
				})
			}
			return false
		},
	)
}
