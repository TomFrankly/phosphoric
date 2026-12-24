/**
 * The app's icon module: the Vite plugin's `icons` option points the kit's `#app-icons` at this file,
 * so ParasolIcon loads it with the first icon it draws.
 *
 * It registers the kit's base set (about 370 icons, mostly Lucide), which has every icon the kit's own
 * parts draw. A name that isn't registered still draws, but is fetched from the Iconify API first.
 * To add one, register its data here too (from an @iconify-json package, as apps/bench does).
 */
import { addIcon } from '@iconify/svelte'
import icons from '@parasolui/ui/icons/base.json'

for (const [name, data] of Object.entries(icons)) addIcon(name, data)

export type AppIconName = keyof typeof icons

declare global {
	// The kit's `icon` props then take only registered names, so a typo fails svelte-check.
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	interface ParasolIconNames extends Record<AppIconName, true> {}
}
