// The desk colours a person picks from behind the paper sheet (Paper mode): data, not theme colours.

/** A desk colour: a name for the picker and its hex. */
export type PaperDeskColor = { label: string; value: string }

/** The desk colours, in two rows for a picker: Light and Dark. Warm gray is the default. */
export const PAPER_DESK_COLORS: { light: PaperDeskColor[]; dark: PaperDeskColor[] } = {
	light: [
		{ label: 'Warm gray', value: '#d4d0cc' },
		{ label: 'Soft rose', value: '#d4b5b5' },
		{ label: 'Peach', value: '#d4c4b0' },
		{ label: 'Soft yellow', value: '#d4d0a8' },
		{ label: 'Sage', value: '#b0c4a8' },
		{ label: 'Sky', value: '#a8bcd4' },
		{ label: 'Lavender', value: '#bfb0d4' },
		{ label: 'Teal', value: '#a8c8c4' },
	],
	dark: [
		{ label: 'Charcoal', value: '#4a4744' },
		{ label: 'Dark rose', value: '#5c3d3d' },
		{ label: 'Dark peach', value: '#5c4a38' },
		{ label: 'Dark olive', value: '#5c5830' },
		{ label: 'Dark sage', value: '#3a5438' },
		{ label: 'Slate', value: '#384a5c' },
		{ label: 'Dark lavender', value: '#4a3a5c' },
		{ label: 'Dark teal', value: '#385450' },
	],
}

/** The desk's color when none is picked. */
export const PAPER_DESK_DEFAULT_COLOR = '#d4d0cc'
