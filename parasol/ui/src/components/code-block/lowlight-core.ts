/**
 * lowlight's core alone, for highlight.ts to import on first use. A named re-export is tree-shaken
 * to createLowlight; importing 'lowlight' dynamically would bring its index, with every grammar.
 */
export { createLowlight } from 'lowlight'
