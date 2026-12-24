// Tab rows: PaneTabs (a pane's own tabs: fill or underline, "N more" or scroll) and DocTabs (open
// documents: close, reorder, pin, overflow scroll), with TabPanel for the panel they show.
export { default as PaneTabs, type PaneTab } from './pane-tabs.svelte'
export { default as DocTabs, type DocTab } from './doc-tabs.svelte'
export { default as TabPanel } from './tab-panel.svelte'
export { afterClose, fitTabs, moveBounds, moveBy, reorder, stepTab, dropIndex } from './tabs-logic'
export { TabSet, tabStamp, type OpenTab, type OpenHow, type SavedTabSet } from './tab-set.svelte'
// The content area split into groups of tabs (VS Code's editor groups): DocLayout holds the tree, DocGroups draws it.
export { default as DocGroups } from './doc-groups.svelte'
export {
	DocLayout,
	leaves,
	minSize,
	resizePair,
	type DocGroup,
	type DocSplit,
	type DocNode,
	type SplitSide,
	type LayoutOpenHow,
	type SavedDocNode,
	type SavedDocLayout,
} from './doc-layout.svelte'
// A row that scrolls sideways with no scroll bar and fades at a side with more (the strips' own; a property row's too).
export { fadeMask as stripFadeMask, scrollEdges, revealItem, wheelSideways } from './strip-scroll'
// The open policy over a DocLayout (show / Open in new tab / jump to its tab, close, reopen, keep across a reload).
export { ContentTabs, keepTabs, keptTabs, type ContentTabsOptions, type SavedContentTabs } from './content-tabs.svelte'
