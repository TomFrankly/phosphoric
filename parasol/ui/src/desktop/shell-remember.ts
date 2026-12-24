/**
 * Whether the parts in a DesktopShell keep their layout across visits (a Sidebar's width, a
 * DockPane's size), in localStorage under their `id`. True outside a shell; an embedded shell
 * says false unless the app asks (`remember`).
 */
import { getContext, setContext } from 'svelte'

const KEY = Symbol('parasol-shell-remember')

export function provideShellRemember(remembers: () => boolean) {
	setContext(KEY, remembers)
}

export const shellRemembers = (): (() => boolean) => getContext<(() => boolean) | undefined>(KEY) ?? (() => true)

const EMBEDDED = Symbol('parasol-shell-embedded')

/** DesktopShell says whether it sits inside a larger page (`embedded`), so not at the screen's edges. */
export function provideShellEmbedded(embedded: () => boolean) {
	setContext(EMBEDDED, embedded)
}

/** Whether the shell around this part is `embedded`; false outside a shell. */
export const shellEmbedded = (): (() => boolean) => getContext<(() => boolean) | undefined>(EMBEDDED) ?? (() => false)
