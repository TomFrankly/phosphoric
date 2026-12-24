/**
 * The import rules of ARCHITECTURE.md's Layers, checked on the source (test files aside): what
 * model/, core/, markdown/ and extensions/ may import, that none of them reads the page preset's
 * schema (each reads `state.schema` or `ctx.schema`), that code reaches an extension only through
 * its index.ts, and that only ui/, presets/ and source/ load Svelte or the UI kit.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(src, '..', 'package.json'), 'utf8')) as { dependencies: Record<string, string> };

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return files(path);
		return /\.(ts|svelte)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
	});
}

/** Every import (and re-export) in a file: the specifier and, for a relative one, the file or folder it names under src/. */
function imports(file: string): { spec: string; target: string | null }[] {
	const text = readFileSync(file, 'utf8');
	const out: { spec: string; target: string | null }[] = [];
	for (const m of text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
		const spec = m[1] ?? m[2];
		out.push({ spec, target: spec.startsWith('.') ? relative(src, resolve(dirname(file), spec)) : null });
	}
	return out;
}

const under = (dir: string) => files(join(src, dir)).map((f) => ({ file: relative(src, f), imports: imports(f) }));
const everything = () => files(src).map((f) => ({ file: relative(src, f), imports: imports(f) }));
const pm = (spec: string) => spec.startsWith('prosemirror-');
/** A bare import of one of the package's own dependencies (not a peer: those are the app's). */
const dependency = (spec: string) => Object.keys(pkg.dependencies).some((d) => spec === d || spec.startsWith(`${d}/`));
/** Relative imports whose target is outside the given top-level folders, as `file → spec`. */
const reachingOutside = (dir: string, allowed: RegExp, bare: (spec: string) => boolean = pm) =>
	under(dir).flatMap(({ file, imports }) => imports.filter((i) => (i.target ? !allowed.test(i.target) : !bare(i.spec))).map((i) => `${file} → ${i.spec}`));

describe('import rules', () => {
	it('no extension, model, core or markdown code imports the page preset (or its schema)', () => {
		const bad = ['extensions', 'model', 'core', 'markdown'].flatMap(under).flatMap(({ file, imports }) =>
			imports.filter((i) => i.target && /^(presets|compat)(\/|$)/.test(i.target)).map((i) => `${file} → ${i.spec}`),
		);
		expect(bad).toEqual([]);
	});

	it('model/ imports only ProseMirror', () => {
		expect(reachingOutside('model', /^model\//)).toEqual([]);
	});

	it('core/ imports only ProseMirror, model/ and itself (and the tree\'s types)', () => {
		// services.ts names the pages service's shape with `import type` from @parasolui/tree: erased, so no tree code comes with it.
		const typesOnly = (file: string) => readFileSync(join(src, file), 'utf8').split('\n').filter((l) => /^\s*(?:import|export)\s/.test(l) && (l.includes("'@parasolui/tree'") || l.includes('"@parasolui/tree"'))).every((l) => /^\s*(?:import|export) type /.test(l));
		const bad = under('core').flatMap(({ file, imports }) =>
			imports.filter((i) => !pm(i.spec) && !/^(core|model)\//.test(i.target ?? '') && !(i.spec === '@parasolui/tree' && typesOnly(file))).map((i) => `${file} → ${i.spec}`),
		);
		expect(bad).toEqual([]);
	});

	it('markdown/ imports only ProseMirror, core/, model/ and itself, never an extension', () => {
		expect(reachingOutside('markdown', /^(core|model|markdown)\//)).toEqual([]);
	});

	it('extensions import only ProseMirror, the package\'s dependencies, core/, model/, markdown/\'s modules and other extensions', () => {
		// markdown/index.ts is the `/markdown` entry: an extension takes the module it needs, never the entry.
		expect(reachingOutside('extensions', /^(core\/|model\/|markdown\/(?!index$)|extensions\/)/, (spec) => pm(spec) || dependency(spec))).toEqual([]);
	});

	it('code reaches an extension only through its index.ts', () => {
		const bad = everything().flatMap(({ file, imports }) => {
			const own = file.startsWith('extensions/') ? file.split('/')[1] : null;
			return imports
				.filter((i) => i.target?.startsWith('extensions/'))
				.filter((i) => {
					const [, name, ...rest] = i.target!.split('/');
					return name !== own && rest.length > 0 && rest.join('/') !== 'index';
				})
				.map((i) => `${file} → ${i.spec}`);
		});
		expect(bad).toEqual([]);
	});

	it('only ui/, presets/ and source/ load Svelte or the UI kit', () => {
		const loadsSvelte = (i: { spec: string; target: string | null }) => ['svelte', '@parasolui/ui'].some((p) => i.spec === p || i.spec.startsWith(`${p}/`)) || /\.svelte(\.ts)?$/.test(i.spec) || !!i.target?.startsWith('ui/');
		const bad = everything()
			.filter(({ file }) => !/^(ui|presets|source)\//.test(file) && file !== 'index.ts')
			.flatMap(({ file, imports }) => imports.filter(loadsSvelte).map((i) => `${file} → ${i.spec}`));
		expect(bad).toEqual([]);
	});
});
