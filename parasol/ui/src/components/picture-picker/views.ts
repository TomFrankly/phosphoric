import type { BrowseView } from '../../source-browser/model'

/** The picture picker's layouts, in its View Options menu: card shapes (width over height), and Masonry. */
export const PICTURE_VIEWS: readonly BrowseView[] = [
	{ id: 'landscape', label: 'Landscape (4:3)', aspect: 4 / 3 },
	{ id: 'wide', label: 'Wide (16:9)', aspect: 16 / 9 },
	{ id: 'square', label: 'Square (1:1)', aspect: 1 },
	{ id: 'portrait', label: 'Portrait (3:4)', aspect: 3 / 4 },
	{ id: 'masonry', label: 'Masonry', masonry: true },
]
