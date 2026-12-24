/**
 * A `<!-- ref-ok: <reason> -->` mark in a doc says a reference near it names another project's
 * file (`doc-refs.mjs` reads it). GitHub hides the comment; anything else that shows a doc drops
 * it with this.
 */
export const withoutRefMarks = (text) => text.replace(/[ \t]*<!--\s*ref-ok:[^<>]*?-->/g, '')
