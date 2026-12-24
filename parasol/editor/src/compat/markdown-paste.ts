/**
 * `@parasolui/editor/markdown-paste`: the plugin that reads pasted Markdown as blocks. The rest of
 * what the old `markdownPaste` module exported has one home each: `markdownToNodes` and
 * `standaloneUrl` in `@parasolui/editor/markdown`, `insertBlocks` in `@parasolui/editor/media`, and
 * the paste's `looksLikeMarkdown` in `@parasolui/editor`.
 */
export { buildMarkdownPastePlugin } from '../extensions/paste';
