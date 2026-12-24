/**
 * The long-page benchmark in jsdom: only with EDITOR_BENCH set, as it takes a while.
 *
 *   EDITOR_BENCH=1 npx vitest run --exclude '.claude/**' packages/editor/src/bench
 *   EDITOR_BENCH=1 EDITOR_BENCH_SIZES=1000,5000 …
 *
 * jsdom lays nothing out, so these are the script's share of each step (the browser's numbers,
 * layout and all, come from the catalog's `#/editor-bench`). Prints a table; checks nothing but
 * that the page comes back as it was.
 */
import { describe, expect, it } from 'vitest';
import { createEditor, readPage } from '../index';
import '../testing/editor';
import { benchDoc } from './doc';
import { runEditorBench, timing, type Timing } from './run';

const sizes = (process.env.EDITOR_BENCH_SIZES ?? '1000,5000,20000').split(',').map(Number);

describe.skipIf(!process.env.EDITOR_BENCH)('editor on a long page (jsdom)', () => {
	const rows: Record<string, Record<string, Timing>> = {};
	for (const n of sizes) {
		it(`${n} blocks`, { timeout: 600_000 }, async () => {
			const json = benchDoc(n);
			const loads: number[] = [];
			let read = 0;
			let view!: ReturnType<typeof createEditor>;
			for (let i = 0; i < 3; i++) {
				view?.destroy();
				document.body.innerHTML = '';
				const t0 = performance.now();
				const doc = readPage(json).doc;
				const t1 = performance.now();
				const mount = document.createElement('div');
				document.body.append(mount);
				view = createEditor(mount, { doc, placeholder: '', onchange: () => {}, onmenus: () => {}, onslashkey: () => false, onerror: () => {}, blockMenu: { onmenu: () => {} } });
				loads.push(performance.now() - t0);
				read = t1 - t0;
			}
			const before = view.state.doc;
			const result = await runEditorBench(view, { keys: 40, moves: 60 });
			expect(view.state.doc.eq(before)).toBe(true);
			rows[n] = { load: timing(loads), read: timing([read]), ...result.steps };
			view.destroy();
			const names = Object.keys(rows[sizes[0]] ?? rows[n]);
			const table = ['step'.padEnd(8) + sizes.map((s) => `${s} (median / p95 ms)`.padStart(26)).join('')];
			for (const name of names) table.push(name.padEnd(8) + sizes.map((s) => (rows[s]?.[name] ? `${rows[s][name].median} / ${rows[s][name].p95}` : '').padStart(26)).join(''));
			console.log(table.join('\n'));
		});
	}
});
