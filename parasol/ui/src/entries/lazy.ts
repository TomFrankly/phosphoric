/**
 * `@parasolui/ui/lazy`: an app's own code that loads on first use (its Settings, the command palette),
 * so a first visit doesn't carry it.
 */
export { lazy, whenIdle, RELOAD_SAYS } from '../lazy.svelte'
export type { Lazy, LazyOptions } from '../lazy.svelte'
export { openLater } from '../open-later'
export type { OpenLaterOptions } from '../open-later'
export { beforeReload, reloadPage, reloadSays } from '../reload'
export type { ReloadPageOptions } from '../reload'
