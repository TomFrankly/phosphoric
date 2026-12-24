/**
 * Each flourish's default, defined by the kit's Vite plugin (packages/ui/vite.mjs). It lives in the
 * package, not the app, so an app that copies the kit type-checks without declaring it.
 */
declare const __PARASOL_FLOURISH_DEFAULTS__: Record<string, boolean> | undefined

/** Whether the build has an sw.js that saves the app (`parasol({ offline })`), defined by the same plugin. */
declare const __PARASOL_OFFLINE__: boolean | undefined
