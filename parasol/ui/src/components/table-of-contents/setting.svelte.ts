/**
 * Where pages show their table of contents: on the left (the default),
 * on the right, or not at all. One choice for every page in the app, remembered in this browser
 * (persisted). TableOfContentsMenu changes it; PageShell reads it.
 */
import { persisted } from '../../persisted.svelte'

export type TocPlacement = 'left' | 'right' | 'off'

export const TOC_PLACEMENTS: { value: TocPlacement; label: string }[] = [
	{ value: 'left', label: 'Left' },
	{ value: 'right', label: 'Right' },
	{ value: 'off', label: 'Off' },
]

export const TOC_SETTING_KEY = 'parasol:table-of-contents'

const isPlacement = (v: unknown): v is TocPlacement => v === 'left' || v === 'right' || v === 'off'

const saved = persisted<{ placement: TocPlacement }>(TOC_SETTING_KEY, { placement: 'left' }, (v) => isPlacement((v as { placement?: unknown } | null)?.placement))

/** The app's table of contents setting: `tocSetting.placement` reads and changes it. */
export const tocSetting = {
	get placement(): TocPlacement {
		return saved.current.placement
	},
	set placement(value: TocPlacement) {
		if (isPlacement(value)) saved.current.placement = value
	},
}
