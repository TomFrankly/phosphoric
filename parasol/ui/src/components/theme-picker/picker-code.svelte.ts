/**
 * The theme picker's code (the gallery of themes, their swatches and the Look page's settings),
 * fetched the first time ThemeMenu's button is pointed at, focused, pressed or opened, so an app
 * that only shows the button carries only the button.
 *
 * Switch, Badge and SettingRow stay in the app's first load, where they were when the picker came
 * with the button. The picker uses them, and so do the settings, menus and panels an app loads
 * right after its first content (the views' later parts). Split off with the picker, they'd be
 * four more small files those parts wait for, which slows them on a slow connection; kept here,
 * they cost about 1.3 KB up front. They're held on the loader so a bundler doesn't drop them as
 * unused. theme-menu.spec.ts and first-load.spec.ts fail if they leave the first load.
 */
import { loadLater } from '../../load-later.svelte'
import { Switch } from '../switch'
import { Badge } from '../badge'
import SettingRow from '../../desktop/SettingRow.svelte'

export const themePicker = Object.assign(loadLater(() => import('./theme-picker.svelte'), 'The theme picker', (m) => m.default), {
	/** Shared with what loads right after the first content: kept in the first load (above). */
	inFirstLoad: [Switch, Badge, SettingRow],
})
