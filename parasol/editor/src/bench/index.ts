/**
 * The editor's long-page benchmark, `@parasolui/editor/bench`: a page of any size (`benchDoc`)
 * and the steps timed on an editor showing it (`runEditorBench`). The catalog's `#/editor-bench`
 * runs it in a browser; `EDITOR_BENCH=1 npx vitest run packages/editor/src/bench` in jsdom.
 *
 */
export { benchDoc, benchHTML, type BenchDocOptions } from './doc';
export { runEditorBench, timing, type BenchOptions, type BenchResult, type Timing } from './run';
