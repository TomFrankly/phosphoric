/**
 * What the design rules say checks each rule agrees with what does. `enforcedBy(root)` reads each
 * rule's **Enforced by** (or **Checked by**) paragraphs, from that line to the next blank line
 * anywhere under the rule's heading, and reports:
 *
 *   lint      a parasol-check lint the registry (lints.mjs) ties to the rule isn't named in a code
 *             mark, or a lint named in one isn't tied to the rule. A line may name another rule's lint by saying whose it
 *             is: `search-clear` (rule 9).
 *   warn      a lint that only warns is named in a paragraph that doesn't say it warns
 *   token     a theme check (packages/tokens/build/theme/checks.json) tied to the rule isn't named,
 *             or the line names one tied to another rule
 *   file      a file the paragraph names (`focus-fit.test.ts`, `packages/ui/src/inert.test.ts`)
 *             isn't tracked
 *   script    a script named on its own (`check:design`) is in no package.json
 *   tier      a Playwright spec that runs only on main (or nightly) is named in a paragraph that
 *             doesn't say so
 *   outside   the paragraph has a `ref-ok` mark: it names another project's file, which no reader
 *             here can open and nothing here runs. A rule nothing here checks says so.
 *
 * `rulesOf` (rules-doc.mjs) reads the rules from one Markdown file and `checkRules` takes that map,
 * so the check can follow the rules to another file.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { codeSpans, tracked } from './doc-refs.mjs'
import { LINTS } from './lints.mjs'
import { codeMarks, rulesOf } from './rules-doc.mjs'

export const RULES_DOC = 'docs/design-rules.md'
export const TOKEN_CHECKS = 'packages/tokens/build/theme/checks.json'
export const PLAYWRIGHT_CONFIG = 'apps/catalog/playwright.config.ts'

const FILE = /\.(?:ts|mjs|cjs|js|json|css|svelte)$/
const BARE_FILE = /(?<![\w./@`-])((?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:ts|mjs|cjs|js|json|css|svelte))(?![\w/-])/g
const SCRIPT = /^[a-z][\w-]*(?::[\w-]+)+$/

/** The Playwright tier a spec runs in, read from the config's lists: every pull request (pr), main, nightly (slow) or load. */
export function specTiers(config) {
	const list = (name) => {
		const m = new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(config)
		if (!m) throw new Error(`${PLAYWRIGHT_CONFIG} has no ${name} list`)
		return [...m[1].matchAll(/'([^']+)'/g)].map((s) => s[1])
	}
	const tiers = new Map()
	for (const [name, tier] of [['A11Y', 'pr'], ['SMOKE', 'pr'], ['SLOW', 'slow'], ['LOAD', 'load']]) for (const spec of list(name)) tiers.set(spec, tier)
	return (file) => tiers.get(file.split('/').pop().replace(/\.spec\.ts$/, '')) ?? 'main'
}

/** What a line naming a spec of each tier says, and what the check tells it when it doesn't. */
const TIER_SAYS = {
	main: [/\bon main\b/, 'runs only on main and with the full-e2e label: say "on main"'],
	slow: [/\bnightly\b/, 'runs only nightly: say "nightly"'],
	load: [/\bnightly\b/, 'runs nightly and with the full-e2e label, not on every pull request: say "nightly"'],
}

/** The files a paragraph names, in code marks or bare: `{a,b}` lists each. */
function filesIn(text) {
	const spans = codeSpans(text.replace(/\n/g, ' '))
	const bare = text.replace(/(`+)(?!`).+?(?<!`)\1(?!`)/gs, ' ')
	const named = [...spans.filter((s) => FILE.test(s) && !/[\s*()]/.test(s) && !/^[.@]/.test(s)), ...[...bare.matchAll(BARE_FILE)].map((m) => m[1])]
	return named.flatMap((ref) => {
		const m = /^(.*)\{([^{}]+)\}(.*)$/.exec(ref)
		return m ? m[2].split(',').map((alt) => m[1] + alt + m[3]) : [ref]
	})
}

/**
 * Compare rules (from `rulesOf`) with what checks them. `lints`: the registry; `tokenChecks`:
 * checks.json; `files`: the tracked paths; `scripts`: every package.json script; `tierOf`: from
 * `specTiers`. Returns findings `{ rule, line, kind, ref, what }`.
 */
export function checkRules(rules, { lints, tokenChecks, files, scripts, tierOf }) {
	const findings = []
	const add = (rule, line, kind, ref, what) => findings.push({ rule, line, kind, ref, what })
	const fileList = [...files]
	const exists = (ref) => files.has(ref) || fileList.some((f) => f.endsWith(`/${ref}`))
	const tokenById = new Map(tokenChecks.map((c) => [c.id, c]))
	const byId = new Map(lints.map((l) => [l.id, l]))

	for (const lint of lints) if (!rules.has(lint.rule)) add(lint.rule, 0, 'lint', lint.id, `the registry ties ${lint.id} to rule ${lint.rule}, which isn't in the rules`)

	for (const [n, rule] of rules) {
		const named = new Set()
		for (const p of rule.paragraphs) {
			const text = p.text
			if (/ref-ok:/.test(text)) add(n, p.line, 'outside', 'ref-ok', "names another project's file: name only what this repo has, or say \"review. Nothing in this repo checks it.\"")

			for (const { code, after } of codeMarks(text)) {
				const lint = byId.get(code)
				if (!lint) continue
				const owner = /^\s*\(rule (\d+)\)/.exec(after)
				if (owner) {
					if (Number(owner[1]) !== lint.rule) add(n, p.line, 'lint', lint.id, `says ${lint.id} is rule ${owner[1]}'s; the registry ties it to rule ${lint.rule}`)
					continue
				}
				named.add(lint.id)
				if (lint.rule !== n) add(n, p.line, 'lint', lint.id, `names ${lint.id}, which the registry ties to rule ${lint.rule}: drop it or write \`${lint.id}\` (rule ${lint.rule})`)
				else if (lint.level === 'warn' && !/\bwarn/i.test(text)) add(n, p.line, 'warn', lint.id, `${lint.id} only warns (it never fails a run): say so`)
			}

			for (const m of text.matchAll(/theme check(?:'s)? `([\w-]+)`/g)) {
				const check = tokenById.get(m[1])
				if (!check) add(n, p.line, 'token', m[1], `${TOKEN_CHECKS} has no check ${m[1]}`)
				else if (!check.rules.includes(n)) add(n, p.line, 'token', m[1], `${TOKEN_CHECKS} ties ${m[1]} to rule ${check.rules.join(', ')}, not this one`)
			}

			for (const ref of filesIn(text)) if (!exists(ref)) add(n, p.line, 'file', ref, 'no tracked file has this name')
			for (const span of codeSpans(text.replace(/\n/g, ' '))) if (SCRIPT.test(span) && !scripts.has(span)) add(n, p.line, 'script', span, 'no package.json has this script')
			for (const ref of filesIn(text).filter((f) => f.endsWith('.spec.ts'))) {
				const tier = tierOf(ref)
				const says = TIER_SAYS[tier]
				if (says && !says[0].test(text)) add(n, p.line, 'tier', ref, says[1])
			}
		}

		const line = rule.paragraphs[0]?.line ?? rule.line
		for (const lint of lints.filter((l) => l.rule === n && !named.has(l.id))) add(n, line, 'lint', lint.id, rule.paragraphs.length ? `the registry ties ${lint.id} to this rule: name it` : `the registry ties ${lint.id} to this rule, which has no Enforced by line`)
		const all = rule.paragraphs.map((p) => p.text).join('\n')
		for (const check of tokenChecks.filter((c) => c.rules.includes(n))) {
			if (!codeSpans(all.replace(/\n/g, ' ')).includes(check.id)) add(n, line, 'token', check.id, `${TOKEN_CHECKS} ties ${check.id} to this rule: name it as the theme check's \`${check.id}\``)
		}
	}
	return findings.sort((a, b) => a.rule - b.rule || a.line - b.line)
}

/** Check the rules in `doc` (repo-relative) against the repo at `root`. */
export function enforcedBy(root, { doc = RULES_DOC } = {}) {
	const paths = tracked(root)
	const scripts = new Set(paths.filter((f) => f === 'package.json' || f.endsWith('/package.json')).flatMap((f) => Object.keys(JSON.parse(readFileSync(join(root, f), 'utf8')).scripts ?? {})))
	return checkRules(rulesOf(readFileSync(join(root, doc), 'utf8')), {
		lints: LINTS,
		tokenChecks: JSON.parse(readFileSync(join(root, TOKEN_CHECKS), 'utf8')),
		files: new Set(paths),
		scripts,
		tierOf: specTiers(readFileSync(join(root, PLAYWRIGHT_CONFIG), 'utf8')),
	})
}
