/**
 * The picture picker's code (its picture sources and the Upload and Link browsers), fetched the
 * first time a Cover that can change is pointed at, focused or asked to change, so a page with a
 * cover carries only the cover.
 */
import { loadLater } from '../../load-later.svelte'

export const picturePicker = loadLater(() => import('./picture-picker.svelte'), 'The image picker', (m) => m.default)
