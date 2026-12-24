// @vitest-environment node
/**
 * The schema, the Markdown reader and writer and the model load and run in Node, with no DOM
 * (a server reading or writing pages).
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { toMarkdown } from '../markdown/write';
import { listOrdinals } from '../model/flat';
import { markdownToNodes, standaloneUrl } from '../markdown';
import { schema, safeHref } from './schema';

describe('in Node', () => {
	it('reads and writes Markdown over the page schema', () => {
		expect(typeof document).toBe('undefined');
		const nodes = markdownToNodes('# Title\n\n- one\n  - two\n\n**bold** [link](https://example.com)', schema)!;
		const doc = schema.nodes.doc.create(null, nodes);
		expect(toMarkdown(doc)).toBe('# Title\n\n- one\n  - two\n\n**bold** [link](https://example.com)');
		expect(standaloneUrl(' https://example.com ')).toBe('https://example.com');
		expect(safeHref('javascript:alert(1)')).toBeNull();
		expect(listOrdinals([{ list: true, depth: 0, kind: 'ordered' }]).map((o) => o.ordinal)).toEqual(['1']);
	});

	it('loads every module of model/, core/ and markdown/, and the page preset', async () => {
		const src = fileURLToPath(new URL('..', import.meta.url));
		const modules = ['model', 'core', 'markdown']
			.flatMap((dir) => readdirSync(join(src, dir), { recursive: true, encoding: 'utf8' }).map((file) => join(src, dir, file)))
			.filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
			.concat(join(src, 'presets', 'page.ts'));
		expect(modules.length).toBeGreaterThan(40);
		for (const file of modules) await import(/* @vite-ignore */ file);
	});
});
