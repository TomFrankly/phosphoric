// @vitest-environment node
// The repo's Markdown names only what is in the repo: links, `npm run` scripts and paths in code marks.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
// @ts-expect-error plain JS, no types
import { anchorsOf, docRefs, npmScripts, regionOf, slug } from './src/doc-refs.mjs'
// @ts-expect-error plain JS, no types
import { withoutRefMarks } from './src/ref-marks.mjs'

type Finding = { file: string; line: number; kind: string; ref: string; what: string }
const REPO = resolve(__dirname, '../..')

/** A small repo on disk: each path's text, added to git so the check sees it. */
function repo(files: Record<string, string>) {
	const root = mkdtempSync(join(tmpdir(), 'doc-refs-'))
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true })
		writeFileSync(join(root, path), text)
	}
	execFileSync('git', ['init', '-q'], { cwd: root })
	execFileSync('git', ['add', '-A'], { cwd: root })
	return root
}

const BASE = {
	'package.json': JSON.stringify({ name: 'root', scripts: { test: 'vitest', 'check:design': 'x' }, workspaces: ['packages/*'] }),
	'packages/kit/package.json': JSON.stringify({ name: '@x/kit', scripts: { build: 'x' } }),
	'packages/kit/src/button.ts': '',
	'packages/kit/src/menu/place.ts': '',
	'docs/guide.md': '# Guide\n\n## Getting started\n\n## Getting started\n\n## The `parasol-check` tool\n',
	'.gitignore': 'local-data\n',
}

describe('docRefs', () => {
	const roots: string[] = []
	afterAll(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })))
	const run = (doc: string, extra: Record<string, string> = {}) => {
		const root = repo({ ...BASE, ...extra, 'README.md': doc })
		roots.push(root)
		return (docRefs(root) as Finding[]).map((f) => `${f.file}:${f.line} ${f.kind} ${f.ref}`)
	}

	it('fails on a link to a file, folder or heading that is not there', () => {
		const doc = ['[ok](docs/guide.md) [dir](packages/kit/) [top](#readme) [anchor](docs/guide.md#getting-started-1) [code](docs/guide.md#the-parasol-check-tool)', '[gone](docs/shadcn.md)', '[bad anchor](docs/guide.md#install)', '[up](../elsewhere.md)', '![img](docs/shot.png)', '[web](https://example.com/x.md) [mail](mailto:a@b.c)', '', '# Readme'].join('\n')
		expect(run(doc)).toEqual(['README.md:2 link docs/shadcn.md', 'README.md:3 link docs/guide.md#install', 'README.md:4 link ../elsewhere.md', 'README.md:5 link docs/shot.png'])
	})

	it('fails on an npm script no package.json has, and reads a workspace flag', () => {
		const doc = ['Run `npm run check:design` and `npm test`, then `npm run -s check:design-rules`.', '```sh', 'npm run build -w @x/kit', 'npm -w @x/kit run lint', 'npm run e2e:test', '```', 'npm run build --workspace packages/kit and npm start.'].join('\n')
		expect(run(doc)).toEqual(['README.md:1 script npm run check:design-rules', 'README.md:4 script npm run lint', 'README.md:5 script npm run e2e:test', 'README.md:7 script npm run start'])
	})

	it('fails on a repo path in a code mark that is not there, read from the doc, its package or the root', () => {
		const doc = ['`packages/kit/src/button.ts` `docs/guide.md:12` `packages/kit/src/*.ts` `local-data` `packages/kit/src/{button,menu/place}.ts`', '`scripts/design-rules-baseline.json`', '`src/styles/*.test.ts`', '`docs/checks/ux-review.md`', '`@x/kit/menu` `text/html` `bg-black/10` `a/b` `https://x.dev/a.ts` `{a,b}`', '`packages/kit/src/{button,gone}.ts`'].join('\n')
		expect(run(doc)).toEqual(['README.md:2 path scripts/design-rules-baseline.json', 'README.md:3 path src/styles/*.test.ts', 'README.md:4 path docs/checks/ux-review.md', 'README.md:6 path packages/kit/src/{button,gone}.ts'])
		const pkg = run('', { 'packages/kit/README.md': '`src/button.ts`, `menu/place.ts` and `menu/gone.ts`\n' })
		expect(pkg).toEqual(['packages/kit/README.md:1 path menu/gone.ts'])
	})

	it('counts only what git tracks, and an ignored path only in a tracked folder', () => {
		const root = repo({ ...BASE, 'README.md': '`packages/kit/src/draft.ts` `local-data/x.json` `packages/kit/dist/index.js` `docs/local-data`\n', '.gitignore': 'local-data\ndist\n' })
		roots.push(root)
		writeFileSync(join(root, 'packages/kit/src/draft.ts'), '')
		expect((docRefs(root) as Finding[]).map((f) => f.ref)).toEqual(['packages/kit/src/draft.ts', 'local-data/x.json', 'packages/kit/dist/index.js'])
	})

	it('leaves only the outside reference a mark is about', () => {
		const doc = ['The benchmark app (not in this repo): <!-- ref-ok: the benchmark\'s code -->', '`server/api.ts`', '', '', '`server/conn.ts`', 'its `npm run serve` <!-- ref-ok: the benchmark\'s script -->'].join('\n')
		expect(run(doc)).toEqual(['README.md:5 path server/conn.ts'])
		const mixed = ['`a/b.ts` <!-- ref-ok: another project\'s code -->', '`packages/kit/src/gone.ts`', '[gone](missing.md)', '`npm run nope`'].join('\n')
		expect(run(mixed)).toEqual(['README.md:2 path packages/kit/src/gone.ts', 'README.md:3 link missing.md', 'README.md:4 script npm run nope'])
	})

	it('fails on a snippet that is not its file or region as written', () => {
		const app = ['<script>', '\t// #region count', '\tlet n = $state(0)', '\t// #endregion', '</script>', '', '<!-- #region button -->', '<button onclick={() => n++}>{n}</button>', '<!-- #endregion -->', ''].join('\n')
		const fence = (...code: string[]) => ['```svelte', ...code, '```']
		const doc = [
			'<!-- snippet: src/App.svelte#count -->',
			...fence('let n = $state(0)'),
			'<!-- snippet: packages/kit/src/App.svelte#button -->',
			...fence('<button onclick={() => n++}>{n}</button>'),
			'<!-- snippet: src/App.svelte#count -->',
			...fence('let n = $state(1)'),
			'<!-- snippet: src/App.svelte#gone -->',
			...fence('x'),
			'<!-- snippet: src/Gone.svelte -->',
			...fence('x'),
			'<!-- snippet: src/App.svelte -->',
			'',
			...fence('x'),
		].join('\n')
		expect(run('', { 'packages/kit/src/App.svelte': app, 'packages/kit/README.md': doc })).toEqual([
			'packages/kit/README.md:9 snippet src/App.svelte#count',
			'packages/kit/README.md:13 snippet src/App.svelte#gone',
			'packages/kit/README.md:17 snippet src/Gone.svelte',
			'packages/kit/README.md:21 snippet src/App.svelte',
		])
	})

	it('reads paths in prose only, not in fenced code; skips fixtures', () => {
		const doc = ['```ts', "import x from './lib/gone.ts'", '```', '`lib/gone.ts`'].join('\n')
		expect(run(doc, { 'lib/real.ts': '', 'tests/fixtures/sample.md': '[x](nowhere.md)\n' })).toEqual(['README.md:4 path lib/gone.ts'])
	})
})

describe('the parts', () => {
	it('makes GitHub heading ids', () => {
		expect(slug('The `parasol-check` tool')).toBe('the-parasol-check-tool')
		expect(slug('Rule 1. No **dashed** borders!')).toBe('rule-1-no-dashed-borders')
		expect([...anchorsOf('# A\n## A\n```\n# not a heading\n```\n<a id="kept"></a>\n')]).toEqual(['a', 'a-1', 'kept'])
	})

	it('reads npm scripts and their workspace', () => {
		expect(npmScripts('npm run -s check:rules && npm -w catalog run dev; npm test; npm install x')).toEqual([
			{ script: 'check:rules', workspace: null },
			{ script: 'dev', workspace: 'catalog' },
			{ script: 'test', workspace: null },
		])
	})

	it('takes a region as written, less its indent and the region comments in it', () => {
		const text = ['a', '\t// #region outer', '\t\tb', '\t\t// #region inner', '\t\tc', '\t\t// #endregion', '\td', '\t// #endregion', ''].join('\n')
		expect(regionOf(text, 'outer')).toBe('\tb\n\tc\nd')
		expect(regionOf(text, 'inner')).toBe('c')
		expect(regionOf(text, null)).toBe('a\n\t\tb\n\t\tc\n\td')
		expect(regionOf(text, 'gone')).toBeNull()
	})

	it('drops the marks for a doc shown outside GitHub, and leaves a comment shown as code', () => {
		expect(withoutRefMarks('`server/api.ts` <!-- ref-ok: the app\'s code -->\nkeep `<!-- button-ok: <reason> -->`')).toBe('`server/api.ts`\nkeep `<!-- button-ok: <reason> -->`')
	})
})

it("every reference in this repo's Markdown resolves", () => {
	const findings = (docRefs(REPO) as Finding[]).map((f) => `${f.file}:${f.line} ${f.kind} ${f.ref}: ${f.what}`)
	expect(findings, 'Fix each reference, or mark one outside the repo with <!-- ref-ok: <reason> --> (packages/checks/src/doc-refs.mjs)').toEqual([])
})
