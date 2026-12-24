// A page's table of contents on its side (Google Docs' outline): the rail, the page-tracking version, the ⋯ menu choice and their helpers.
export { default as TableOfContents } from './table-of-contents.svelte'
export { default as PageTableOfContents } from './page-table-of-contents.svelte'
export { default as TableOfContentsMenu } from './table-of-contents-menu.svelte'
export { pageHeadings, headingElements, currentHeading, focusHeading, sameHeadings, TOC_HEADINGS, TOC_SKIP, type TocHeading } from './toc'
export { scrollToSettled, type SettleOptions } from './settle-scroll'
export { tocSetting, TOC_PLACEMENTS, TOC_SETTING_KEY, type TocPlacement } from './setting.svelte'
