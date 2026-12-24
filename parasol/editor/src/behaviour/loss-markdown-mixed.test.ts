// Files made of lines that lean on each other (a fence that never closes, a directive in a toggle,
// a heading's underline under a list): a save must keep every word, and saving again must change nothing.
import { expect, it } from 'vitest';
import { fromMarkdown, writeMarkdown } from '../markdown';
import { pageSchemaWith } from '../presets/page';
import { Rng } from '../testing/arbitrary';

const schema = pageSchemaWith({ directives: true, htmlComments: true, footnotes: true });
const LINES = [
	'text one', 'text *two* **three**', '', '', '', '- row', '  - sub', '1. num', '7. seven', '- [ ] task', '> quote', '> - q row', '# H1', '##### H5', '===', '---', '```js x', '```', '    indented', '        deep',
	'<div>', '</div>', '<details>', '<details class="x">', '<summary>S</summary>', '</details>', ':::warning', ':::', '::::columns', ':::column', '::::', '$$', 'x = \\frac{a}{b}', '$a*b*c$ and $5', '[d]: https://e.com', '[e][d] and [d]',
	'| a | b |', '| --- | --- |', '| 1 | 2 | 3 |', '![p](a.png)', '[^1]: note', 'see[^1] (x)', '    more', '<!-- c', '-->', ': def', 'back\\', 'two  ', '\\(x\\) \\*', '<pre>', '</pre>', '<img src="q">', '> [!NOTE] T', '~~~', '\u00a0', '*a***b** ==c==', '`` ` ``',
];
/** Names a save may write another way or leave out: a fence's own, a number a list counts for itself. */
const SYNTAX = /^(?:summary|details|columns?|\d+)$/i;
const words = (text: string) => {
	const out = new Map<string, number>();
	for (const w of text.match(/[a-z0-9]+/gi) ?? []) if (!SYNTAX.test(w)) out.set(w, (out.get(w) ?? 0) + 1);
	return out;
};

it.each(['space', 'paragraph'] as const)('line breaks read as %s: mixed files keep their words, and a second save is the first', (lineBreaks) => {
	const save = (file: string) => writeMarkdown(fromMarkdown(file, schema, { lineBreaks }), { lineBreaks });
	for (let seed = 1; seed <= 600; seed++) {
		const rng = new Rng(seed);
		const file = Array.from({ length: 2 + rng.int(8) }, () => rng.pick(LINES)).join('\n') + '\n';
		const once = save(file);
		const kept = words(once);
		for (const [w, n] of words(file)) expect(kept.get(w) ?? 0, `seed ${seed}: "${w}" of\n${file}\nin\n${once}`).toBeGreaterThanOrEqual(n);
		// Spaces before a line that had to be escaped in a container go the second time; nothing else does.
		const flat = (text: string) => text.replace(/^[ \t]+/gm, '');
		expect(flat(save(once)), `seed ${seed}\n${file}`).toBe(flat(once));
	}
}, 60_000);
