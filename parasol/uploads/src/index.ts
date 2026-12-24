/**
 * @parasolui/uploads: one safe way in for files people drop, paste or pick.
 *
 *   const { files, rejected } = await takeFiles(event, { kinds: ['image', 'svg'], maxFiles: 20 });
 *
 * See take.ts for the steps every file goes through, and show.ts for the one safe way to show a
 * file. Cleaning an SVG needs a DOM: the browser's, or in Node and workers one passed to
 * `setSvgWindow` (see svg.ts). In a Worker, import `@parasolui/uploads/sniff` (no DOM, no DOMPurify).
 */
export { takeFiles, takeFile, cleanFile, dragHasFiles, pasteHasFiles, rejectionMessage, safeName, OTHERS_MAX_BYTES } from './take';
export { cleanAny } from './any';
export type { UploadRule, Upload, Rejection, RejectReason, FileSource } from './take';
export { KINDS, acceptOf, kindOf, matchKind, extensionOf, formatBytes } from './kinds';
export type { UploadKind, KindName } from './kinds';
export { sniffType, looksLikeSvg, EXTENSION, ALIASES, SNIFF_BYTES } from './sniff';
export { headersFor, INERT_TYPES, isInert } from './headers';
export type { InertType } from './headers';
export { showFile, opensInTab, textPreview, TEXT_PREVIEW_BYTES } from './show';
export { pictureDataUrl, INLINE_PICTURE_MAX_BYTES, INLINE_PICTURE_TYPES } from './inline';
export type { ShowAs, Shown } from './show';
export type { SniffedType } from './sniff';
export { sanitizeSvg, cleanCss, setSvgWindow } from './svg';
export type { SvgWindow } from './svg';
export { stripMetadata, stripFile, stripJpeg, stripPng, stripWebp, removeGps } from './metadata';
export type { MetadataLevel } from './metadata';
