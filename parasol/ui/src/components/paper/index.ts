// Paper mode: the page as a sheet of paper on a desk (a colour or a painting, which can breathe).
// Importing this (or PaperDesk) brings in paper.css, the `[data-parasol-paper]` / `[data-parasol-paper-sheet]` contract.
import './paper.css'
export { default as PaperDesk } from './paper-desk.svelte'
export { default as PaperReposition } from './paper-reposition.svelte'
export { paperFocus, PAPER_FOCUS_KEY, type PaperFocus } from './paper-focus.svelte'
export {
	paperBackgrounds,
	addPaperBackgrounds,
	setPaperUploader,
	paperUploader,
	type PaperUploader,
	paperBackground,
	PAPER_DESK_COLORS,
	PAPER_DESK_DEFAULT_COLOR,
	PAPER_PAINTINGS,
	type PaperBackground,
	type PaperBackgroundGroup,
	type PaperDeskColor,
} from './backgrounds.svelte'
export { PAPER_MOTION_DEFAULTS, paperMotionSettings, coverScale, type PaperMotionSettings } from './paper-motion'
export { preloadPaper, paperReady, PAPER_READY_TIMEOUT, type PaperReady } from './preload'
export { paperPaintings, paperUploads, hasPaperUploads, paperColors, deskOf, chosenOf, swatch, type Desk } from './paper-sources'
export { default as PaperBackgroundPicker } from './paper-background-picker.svelte'
export { default as PaperBackgroundField } from './paper-background-field.svelte'
