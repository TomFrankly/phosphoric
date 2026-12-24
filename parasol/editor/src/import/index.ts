/**
 * `@parasolui/editor/import`: files from elsewhere as the editor's documents.
 *
 * - Markdown (no DOM, loads in Node): `importMarkdown(text, { split })` gives `{ fields, title, body }`
 *   for each document, the front matter read by `readFrontMatter` / `parseYaml`. The app maps the
 *   fields to its own and reads each body with `fromMarkdown` (or keeps it as Markdown).
 * - Word (.docx, in the browser): `importDocx(bytes, { schema, convertToHtml })` with the app's
 *   mammoth, through `htmlToDoc`, which cleans the HTML (`cleanImportedHtml`) before the schema
 *   reads it. `splitDoc` splits a document at its headings.
 */
export { importMarkdown, splitMarkdown, plainHeading, type ImportedMarkdown, type MarkdownImportOptions, type MarkdownPart } from './markdown-import';
export { readFrontMatter, parseYaml, yamlScalar, type FrontMatterFields, type FrontMatterValue } from './front-matter';
export { cleanImportedHtml, htmlToDoc } from './html-import';
export { importDocx, splitDoc, type ConvertToHtml, type DocxImportOptions, type ImportedDocx } from './docx-import';
