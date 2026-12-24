/**
 * Showing one section of a page (a heading and what is under it) and hiding the rest: an
 * outline drill-in.
 *
 * Safe for shared pages (a collaborator's change is never refused, and showing a section never
 * changes the document), with the drill-in's parts: renaming the section's heading
 * from the title, a click below the text, the line in an empty section.
 */
import type { Extension } from '../../core/extension';
import { sectionPlugin } from './section';

export { addLineAtEnd, bodyBounds, renameSection, sectionPlugin, showSection, shownSection, startEmptySection } from './section';
export { docHeadings, findSection, headingAtCaret, headingPath, pageHeadings, samePath, sectionBlocks, type PageHeading, type SectionRange, type SectionStep } from './headings';

export const section: Extension = {
	name: 'section',
	requires: ['heading'],
	// -1000, last: its filter sees every other plugin's changes, and its selection fix comes after theirs.
	plugins: ({ options }) => [{ plugin: sectionPlugin(options), priority: -1000 }],
};
