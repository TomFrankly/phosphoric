/**
 * `@parasolui/editor/schema`, as it was before the restructure: the page schema and the
 * helpers that lived beside it. Loads without Svelte or a DOM.
 */
export { emptyDoc, isEmptyDoc, schema, pageSchemaWith, type PageExtras } from '../presets/page';
// Reading a saved page into a schema, without the editor's barrel (a task board's notes).
export { readDoc, readNode, isNode, docJSON, type ReadResult } from '../model/read';
export { embedUrl, isClipUrl, isPictureUrl, mediaPath, mediaUrl, setMediaPaths, type MediaPaths } from '../extensions/media';
export { safeHref } from '../extensions/link';
// A page's plain text, a database view block as one line (fb-tabs): what a server indexes for search.
export { pageText } from '../model/text';
