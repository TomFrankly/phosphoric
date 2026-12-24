/**
 * The editor's test harness: doc builders with caret and selection markers, a real editor in
 * jsdom, keys, typing and paste, and a doc-and-selection comparison. See ARCHITECTURE.md, Tests.
 */
export * from './builders';
export { compose, composing, endComposition } from './compose';
export { dumpDoc, dumpTagged, selectionFromTags } from './dump';
export { caretAt, check, cleanup, deleteInDom, dump, editorWith, expectAfter, expectDoc, keyEvent, keyTaken, paste, press, run, select, type, typeInDom, type HarnessOptions, type Step, type Case, type PasteData, withoutIds } from './editor';
