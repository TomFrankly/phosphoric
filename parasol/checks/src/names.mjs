/**
 * Names that have a standard form (rule 111). Each entry is a name a thread made up, the name
 * people already know from other apps, and when it was corrected. Add a line each time a name
 * is corrected, so the same name can't come back. `whole` entries count only when they are the
 * whole label ("Most first"), not words in a sentence ("the main colors, biggest first").
 */
export const NAMES = [
	{ bad: /\bhand[- ]?placed\b/i, use: 'Manual', from: '2026-11-22, group order: Notion, Airtable and Sheets call a drag-to-order sort Manual' },
	{ whole: true, bad: /^(?:fewest|lowest|smallest|least) first$/i, use: 'Low → High', from: '2026-11-22, group order direction' },
	{ whole: true, bad: /^(?:most|highest|largest|biggest) first$/i, use: 'High → Low', from: '2026-11-22, group order direction' },
	{ whole: true, bad: /^(?:oldest|earliest) first$/i, use: 'Old → New', from: '2026-11-22, to match Low → High' },
	{ whole: true, bad: /^(?:newest|latest) first$/i, use: 'New → Old', from: '2026-11-22, to match High → Low' },
	// Words a person reads (a string with a space in it), not a key, a path or a type: 'picture', '@parasolui/ui/picture-picker', 'parasol-picture'.
	{ whole: true, bad: /^Pictures?$/, use: 'Image', from: '2026-11-24, a one-word label ("Picture"); lowercase \'picture\' alone is a key' },
	{ bad: /^(?=[^\n]*\s)[^\n]*(?<![\w\-/.@:#$])pictures?(?!['\w\-/.:])/i, use: 'image', from: '2026-11-24, the icon and cover pickers: Notion, Figma, Google Docs and macOS say image ("Upload image", "Copy image")' },
	// US spelling (rule 112): the labels that were British until 2026-12-04. The us-spelling lint catches the word anywhere; these keep the label itself.
	{ whole: true, bad: /^(?:Colours?|(?:Text|Background|Icon|Paper|Desk|Last) colours?)$/, use: 'Color', from: '2026-12-04, US spelling (the block menu\'s Colour, Text colour, Background colour)' },
	{ whole: true, bad: /^(?:Light|Dark) colours$/, use: 'Light colors / Dark colors', from: '2026-12-04, the paper desk menu (rule 112)' },
	{ whole: true, bad: /^Licence$/, use: 'License', from: '2026-12-04, the picture details row (rule 112)' },
	{ whole: true, bad: /^Cancelled$/, use: 'Canceled', from: '2026-12-04, the shortcut recorder\'s announcement (rule 112)' },
	{ whole: true, bad: /^Centre$/, use: 'Center', from: '2026-12-04, alignment labels (rule 112)' },
	{ whole: true, bad: /^Favourites?$/, use: 'Favorite', from: '2026-12-04 (rule 112)' },
	{ whole: true, bad: /^Greys?$/, use: 'Gray', from: '2026-12-04, the token catalog\'s Greys group (rule 112)' },
	{ whole: true, bad: /^Behaviour$/, use: 'Behavior', from: '2026-12-04, the flourish kind (rule 112)' },
]

/**
 * Words chatbots overuse that have no place in a label, a tooltip or a message in the app
 * (Wikipedia: Signs of AI writing). The plain word is almost always shorter.
 */
export const CHATBOT = /\b(?:delve|seamless(?:ly)?|effortless(?:ly)?|leverag(?:e|es|ing)|empower(?:s|ing)?|supercharg(?:e|es|ing)|elevate (?:your|the)|unlock (?:your|the)|streamline(?:s|d)?)\b/i
