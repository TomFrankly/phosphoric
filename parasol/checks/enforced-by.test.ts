// @vitest-environment node
// Each design rule's Enforced by line agrees with the lint registry and names only what is in the repo.
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS, no types
import { checkRules, enforcedBy, specTiers } from './src/enforced-by.mjs'
// @ts-expect-error plain JS, no types
import { byReview, rulesOf } from './src/rules-doc.mjs'

type Finding = { rule: number; line: number; kind: string; ref: string; what: string }
const REPO = resolve(__dirname, '../..')

const LINTS = [
	{ id: 'no-dashed-borders', rule: 1, level: 'error' },
	{ id: 'search-clear', rule: 2, level: 'warn' },
	{ id: 'raw-button', rule: 3, level: 'error' },
]
const CONFIG = "const A11Y = ['a11y']\nconst SMOKE = ['smoke', 'tab-strip']\nconst SLOW = ['perf']\nconst LOAD = ['first-load']\n"
const CONTEXT = {
	lints: LINTS,
	tokenChecks: [{ id: 'floors', rules: [2] }],
	files: new Set(['packages/ui/src/focus-fit.test.ts', 'apps/catalog/tests/chat.spec.ts', 'apps/catalog/tests/tab-strip.spec.ts', 'apps/catalog/tests/perf.spec.ts', 'apps/catalog/tests/first-load.spec.ts']),
	scripts: new Set(['check:design', 'test']),
	tierOf: specTiers(CONFIG),
}

/** The findings for a rules doc, as `rule kind ref`. */
const run = (doc: string, context = CONTEXT) => (checkRules(rulesOf(doc), context) as Finding[]).map((f) => `${f.rule} ${f.kind} ${f.ref}`)

/** A doc whose three rules each name their own lint, the warning saying it warns: passes as is. */
const rule = (n: number, line: string) => `## ${n}. Rule ${n}\n\nText.\n\n${line}\n`
const GOOD = [rule(1, '**Enforced by:** `parasol-check` (`no-dashed-borders`).'), rule(2, '**Enforced by:** `search-clear`, which warns, and the theme check\'s `floors`.'), rule(3, '**Checked by:** `raw-button`.')].join('\n')

describe('checkRules', () => {
	it('passes a doc that agrees with the registry', () => {
		expect(run(GOOD)).toEqual([])
	})

	it("fails on a lint the registry ties to another rule, unless the line says whose it is", () => {
		const doc = GOOD.replace('(`no-dashed-borders`)', '(`no-dashed-borders`, `raw-button`)')
		expect(run(doc)).toEqual(['1 lint raw-button'])
		expect(run(GOOD.replace('(`no-dashed-borders`)', '(`no-dashed-borders`; `raw-button` (rule 3))'))).toEqual([])
		expect(run(GOOD.replace('(`no-dashed-borders`)', '(`no-dashed-borders`; `raw-button` (rule 9))'))).toEqual(['1 lint raw-button'])
	})

	it('reads lint names in code marks only, so a plain word in the prose is not a lint', () => {
		expect(run(GOOD.replace('(`no-dashed-borders`).', '(`no-dashed-borders`); a long list should virtualize, and raw-button work is review.'), { ...CONTEXT, lints: [...LINTS, { id: 'virtualize', rule: 9, level: 'warn' }] })).toEqual(['9 lint virtualize'])
		expect(run(GOOD.replace('**Checked by:** `raw-button`.', '**Checked by:** raw-button.'))).toEqual(['3 lint raw-button'])
	})

	it('fails on a rule with a lint that its lines leave out, or that has no line', () => {
		expect(run(GOOD.replace('**Checked by:** `raw-button`.', '**Checked by:** review.'))).toEqual(['3 lint raw-button'])
		expect(run(GOOD.replace('**Checked by:** `raw-button`.', ''))).toEqual(['3 lint raw-button'])
		expect(run(GOOD, { ...CONTEXT, lints: [...LINTS, { id: 'gone-rule', rule: 7, level: 'error' }] })).toEqual(['7 lint gone-rule'])
	})

	it('fails on a named file the repo does not track, bare or as a path', () => {
		const doc = GOOD.replace('(`no-dashed-borders`).', '(`no-dashed-borders`), `focus-fit.test.ts`, `packages/ui/src/{focus-fit,gone}.test.ts`, `list-key-scope.test.ts` and twglobal.css.')
		expect(run(doc)).toEqual(['1 file packages/ui/src/gone.test.ts', '1 file list-key-scope.test.ts', '1 file twglobal.css'])
	})

	it("fails on another project's file marked ref-ok, a script no package.json has, a warning not called one, and a theme check left out", () => {
		const doc = GOOD.replace('(`no-dashed-borders`).', '(`no-dashed-borders`) and `check:design`; `check:design-rules`. <!-- ref-ok: the extension\'s code -->')
			.replace('`search-clear`, which warns, and the theme check\'s `floors`.', '`search-clear` and the theme check\'s `on-fill`.')
		expect(run(doc)).toEqual(['1 outside ref-ok', '1 script check:design-rules', '2 warn search-clear', '2 token on-fill', '2 token floors'])
	})

	it('fails on a spec that runs only on main or nightly, named in a line that does not say so', () => {
		const doc = GOOD.replace('(`no-dashed-borders`).', '(`no-dashed-borders`), `apps/catalog/tests/chat.spec.ts`, `tab-strip.spec.ts`, `perf.spec.ts` and `first-load.spec.ts`.')
		const found = checkRules(rulesOf(doc), CONTEXT) as Finding[]
		expect(found.map((f) => `${f.kind} ${f.ref}: ${f.what}`)).toEqual([
			'tier apps/catalog/tests/chat.spec.ts: runs only on main and with the full-e2e label: say "on main"',
			'tier perf.spec.ts: runs only nightly: say "nightly"',
			'tier first-load.spec.ts: runs nightly and with the full-e2e label, not on every pull request: say "nightly"',
		])
		expect(run(doc.replace('`first-load.spec.ts`.', '`first-load.spec.ts` (nightly); the chat spec runs on main.'))).toEqual([])
	})
})

describe('the parts', () => {
	it('reads every Enforced by and Checked by paragraph under a rule, to the next rule', () => {
		const doc = ['## 1. One', '**Enforced by:** a', 'b', '', '### Sub', '**Checked by:** c', '## Notes', '**Enforced by:** not a rule', '## 2. Two', 'text'].join('\n')
		const rules = rulesOf(doc)
		expect([...rules.keys()]).toEqual([1, 2])
		expect(rules.get(1).paragraphs).toEqual([
			{ line: 2, text: '**Enforced by:** a\nb' },
			{ line: 6, text: '**Checked by:** c' },
		])
		expect(rules.get(2).paragraphs).toEqual([])
	})

	it('reads the Playwright tiers, and fails loud when a list is gone', () => {
		const tierOf = specTiers(CONFIG)
		expect(['a11y.spec.ts', 'apps/catalog/tests/smoke.spec.ts', 'perf.spec.ts', 'first-load.spec.ts', 'chat.spec.ts'].map(tierOf)).toEqual(['pr', 'pr', 'slow', 'load', 'main'])
		expect(() => specTiers('const SMOKE = []')).toThrow(/A11Y/)
	})

	it('files a rule under review unless a line names a lint, a test, a theme check or agent-check in a code mark', () => {
		expect(byReview([])).toBe(true)
		expect(byReview(['**Enforced by:** review. Nothing in this repo checks it.', '**Checked by:** nothing yet.'])).toBe(true)
		expect(byReview(["**Enforced by:** the kit's `packages/ui/styles/app.css` sets it. Nothing in this repo checks the sizes; review does."])).toBe(true)
		expect(byReview(['**Enforced by:** review; lists should virtualize.'])).toBe(true)
		for (const line of ['**Checked by:** review. `packages/editor/src/a/box-select.test.ts` covers the keys.', '**Enforced by:** `apps/catalog/tests/chat.spec.ts` and review.', '**Enforced by:** `virtualize`, which warns.', "**Enforced by:** the theme check's `floors`.", '**Enforced by:** the shared `agent-check`.']) expect(byReview([line]), line).toBe(false)
	})
})

it("every design rule's Enforced by line agrees with the registry and names only what is in the repo", () => {
	const findings = (enforcedBy(REPO) as Finding[]).map((f) => `rule ${f.rule} (docs/design-rules.md:${f.line}) ${f.kind} ${f.ref}: ${f.what}`)
	expect(findings, 'Fix the line: name the lints lints.mjs ties to the rule and only files in this repo (packages/checks/src/enforced-by.mjs)').toEqual([])
})
