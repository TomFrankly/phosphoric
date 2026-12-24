/**
 * The icon names an app ships. The kit draws every icon through ParasolIcon (icon.svelte, Iconify),
 * and a name the app hasn't bundled is fetched from the Iconify API, or drawn as a gap where the
 * app never fetches (the extension's popup). So the kit doesn't hold an icon list: the app does.
 *
 * - Names: an app lists its bundled names by merging into the global {@link ParasolIconNames}, and
 *   kit props typed {@link IconName} then only take those. Without it, IconName is any string.
 *
 *     declare global {
 *       interface ParasolIconNames extends Record<'lucide:x' | 'lucide:check', true> {}
 *     }
 *
 *   A global, not `declare module '@parasolui/ui/icon'`: svelte-check reaches the package through the
 *   node_modules link and this file through relative imports, so a module augmentation lands on a
 *   second copy and ParasolIcon never sees it.
 *
 * - Data: ParasolIcon imports `#app-icons` (package.json "imports"), an empty module here. An app that
 *   bundles its icons points it at its own module with a bundler alias, so the icon data loads
 *   with the first icon.
 */
declare global {
	/** The app's bundled icon names, as keys. Empty here; the app merges its names in. */
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	interface ParasolIconNames {}
}

export type IconNames = ParasolIconNames

/** A name in the app's icon bundle, or any string when the app lists none. */
export type IconName = keyof ParasolIconNames extends never ? string : Extract<keyof ParasolIconNames, string>
