/**
 * `@parasolui/editor/source`: a page's Markdown as plain text to edit (source mode). Importing this
 * loads only the small Svelte part; CodeMirror comes with `import()` the first time it shows.
 *
 *   import { MarkdownSource } from '@parasolui/editor/source'
 *   <MarkdownSource value={markdown} label="Body, Markdown" onchange={(text) => (markdown = text)} />
 *
 * Kept in @parasolui/editor, not @parasolui/ui: it is a page editor (the rich page's other mode, reading and
 * writing the same Markdown as `@parasolui/editor/markdown`), and the editor package is the one that
 * carries heavy editing libraries so the kit doesn't.
 */
export { default as MarkdownSource } from './MarkdownSource.svelte'
export type { MarkdownSourceHandle, MarkdownSourceOptions } from './types'
