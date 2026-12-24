/**
 * ARCHITECTURE.md's claims about the code, checked against it: block access outside model/
 * (Model), and the lists the document repeats from the code
 * (the src/ tree, the Extension fields, the Markdown priorities, the package's subpaths). The
 * import rules are core/imports.test.ts's; the key and plugin chains presets/page.test.ts's.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSchema } from './core/schema';
import { rulesOf } from './markdown/rules';
import { pageEditorExtensions } from './presets/page-editor';
import { pageExtensionsWith } from './presets/page';

const src = dirname(fileURLToPath(import.meta.url));
const root = resolve(src, '..');
const doc = readFileSync(join(root, 'ARCHITECTURE.md'), 'utf8');

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return files(path);
		return /\.(ts|svelte)$/.test(name) ? [path] : [];
	});
}
const all = files(src).map((f) => ({ file: relative(src, f), text: readFileSync(f, 'utf8') }));
const isTest = (file: string) => /\.test\.ts$/.test(file);

/** The document's section under a `## ` heading, up to the next one. */
function section(title: string): string {
	const at = doc.indexOf(`\n## ${title}\n`);
	expect(at, `ARCHITECTURE.md has a "${title}" section`).toBeGreaterThan(-1);
	const end = doc.indexOf('\n## ', at + 1);
	return doc.slice(at, end === -1 ? undefined : end);
}

describe('Model', () => {
	it('reads the top level outside model/ only with a top-level-ok reason', () => {
		const pattern = /\bdoc\.forEach\(|\.node\(1\)|\.index\(0\)|\.before\(1\)|\.after\(1\)/;
		const bad = all
			.filter(({ file }) => !isTest(file) && !file.startsWith('model/'))
			.flatMap(({ file, text }) => {
				const lines = text.split('\n');
				return lines.flatMap((line, i) => (pattern.test(line) && !/top-level-ok:/.test(line) && !/top-level-ok:/.test(lines[i - 1] ?? '') ? [`${file}:${i + 1}: ${line.trim()}`] : []));
			});
		expect(bad).toEqual([]);
	});
});

describe('Layers', () => {
	it('lists every folder of src/ in the tree', () => {
		const tree = section('Layers').match(/```\nsrc\/\n([\s\S]*?)```/)![1];
		const listed = [...tree.matchAll(/^ {2}(\S+?)\/? /gm)].map((m) => m[1]);
		const real = readdirSync(src).filter((name) => statSync(join(src, name)).isDirectory() || name === 'index.ts');
		expect(listed.sort()).toEqual(real.sort());
	});
});

describe('Extensions', () => {
	it('names the same fields as core/extension.ts', () => {
		const code = readFileSync(join(src, 'core/extension.ts'), 'utf8');
		const body = code.slice(code.indexOf('export interface Extension {'));
		const fields = (text: string) => [...text.slice(0, text.indexOf('\n}')).matchAll(/^\s+(\w+)\??[:(]/gm)].map((m) => m[1]);
		const listed = section('Extensions').match(/```ts\n(interface Extension \{[\s\S]*?\n\})/)![1];
		expect(fields(listed).sort()).toEqual(fields(body).sort());
	});
});

describe('Markdown', () => {
	// The page editor with every option that adds Markdown on.
	const schema = buildSchema([...pageExtensionsWith({ directives: true, htmlComments: true, footnotes: true }, pageEditorExtensions)]);
	const text = section('Markdown');
	const bullet = (name: string) => text.slice(text.indexOf(`- **${name}**`)).split('\n- ')[0];
	const pairs = (s: string) => [...s.matchAll(/`([\w-]+)` (-?\d+)/g)].map((m) => `${m[1]} ${m[2]}`);

	it('gives the block rules in their order, with their priorities', () => {
		const priorities = bullet('Block priorities');
		const blocks = pairs(priorities.slice(0, priorities.indexOf('Inline')));
		expect(blocks).toEqual(rulesOf(schema).blocks.map((r) => `${r.name} ${r.priority ?? 0}`));
	});

	it('gives the inline rules at `[` in their order', () => {
		const priorities = bullet('Block priorities');
		const inline = pairs(priorities.slice(priorities.indexOf('Inline')));
		expect(inline).toEqual((rulesOf(schema).inline.get('[') ?? []).map((r) => `${r.name} ${r.priority ?? 0}`));
	});
});

describe('Public API', () => {
	it('names every subpath of package.json, and no other', () => {
		const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { exports: Record<string, unknown> };
		const subpaths = Object.keys(pkg.exports)
			.filter((k) => k !== '.')
			.map((k) => k.slice(1));
		const named = [...section('Public API').matchAll(/`(?:@parasolui\/editor)?(\/[\w./-]+)`/g)].map((m) => m[1]);
		expect([...new Set(named)].sort()).toEqual(subpaths.sort());
	});
});
