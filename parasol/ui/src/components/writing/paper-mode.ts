/**
 * Turning Paper mode on for a page without showing an empty desk first (its
 * content/paper.ts): the desk's picture (writingSetting.paper.image) is loaded and decoded before
 * the mode shows, up to 1.2 s (paperReady), after which the desk's color shows and the picture fades
 * in when it arrives. Turning it off, or on again meanwhile, drops the older wait, so quick toggles
 * never land on a stale state.
 *
 * An app's ⋯ menu (WritingMenu's `paper`), its palette row and its key all go through here. The
 * palette row's `prepare` and the ⋯ menu opening call `preloadDesk()` to start the picture early.
 */
import { paperBackground } from '../paper/backgrounds.svelte'
import { paperReady, preloadPaper } from '../paper/preload'
import { writingModes, writingSetting } from './setting.svelte'

const ready = paperReady()

/** The desk's picture now, or null for a color. */
const deskPicture = () => paperBackground(writingSetting.paper.image)

/** Starts loading the desk's picture, on a sign that Paper mode is about to be turned on. */
export function preloadDesk(): void {
	void preloadPaper(deskPicture()).catch(() => {})
}

/** Paper mode on or off for a page; on waits for the desk's picture (at most 1.2 s). */
export async function setPaper(id: string, on: boolean): Promise<void> {
	if (!on) {
		ready.cancel()
		writingModes.set(id, 'paper', false)
		return
	}
	if (writingModes.on(id, 'paper')) return
	if (await ready(deskPicture())) writingModes.set(id, 'paper', true)
}

/** Paper mode the other way round for a page. */
export const togglePaper = (id: string): Promise<void> => setPaper(id, !writingModes.on(id, 'paper'))
