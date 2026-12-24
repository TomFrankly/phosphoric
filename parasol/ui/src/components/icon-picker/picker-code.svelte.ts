/**
 * The icon picker's code (its icon sets and the Upload and Link browsers), fetched the first time
 * an EditableIcon is pointed at, focused or opened, so a page of editable icons carries only the
 * icons.
 */
import { loadLater } from '../../load-later.svelte'

export const picker = loadLater(() => import('./icon-picker.svelte'), 'The icon picker', (m) => m.default)
