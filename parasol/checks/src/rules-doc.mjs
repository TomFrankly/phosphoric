/**
 * The design rules' **Enforced by** (or **Checked by**) lines, read from a rules doc: `rulesOf`
 * finds them per rule and `byReview` says whether they name a check or leave the rule to review.
 * `enforced-by.mjs` checks the lines against the repo; the catalog groups rules with these.
 */
import { LINTS } from './lints.mjs'

const ENFORCED = /^\*\*(?:Enforced|Checked) by:?\*\*/
const CODE_SPAN = /(`+)(?!`)(.+?)(?<!`)\1(?!`)/g
const TEST_FILE = /\.(?:test|spec)\.(?:[cm]?[jt]s)$/
const LINT_IDS = new Set(LINTS.map((l) => l.id))

/** Each code mark in a paragraph, with where it ends (line breaks read as spaces). */
export function codeMarks(text) {
	const flat = text.replace(/\n/g, ' ')
	return [...flat.matchAll(CODE_SPAN)].map((m) => ({ code: m[2].trim(), after: flat.slice(m.index + m[0].length) }))
}

/** Each rule in a Markdown file: number → { line, paragraphs: [{ line, text }] }. */
export function rulesOf(text) {
	const lines = text.split('\n')
	const rules = new Map()
	let rule = null
	for (let i = 0; i < lines.length; i++) {
		const head = /^## (\d+)\. /.exec(lines[i])
		if (head) {
			rule = { line: i + 1, paragraphs: [] }
			rules.set(Number(head[1]), rule)
			continue
		}
		if (/^## /.test(lines[i])) rule = null
		if (!rule || !ENFORCED.test(lines[i])) continue
		let end = i
		while (end + 1 < lines.length && lines[end + 1].trim() && !/^#/.test(lines[end + 1])) end++
		rule.paragraphs.push({ line: i + 1, text: lines.slice(i, end + 1).join('\n') })
		i = end
	}
	return rules
}

/** Whether a paragraph names a check, in a code mark: a parasol-check lint, a test or spec file, a theme check or agent-check. */
const namesCheck = (text) => /theme check(?:'s)? `[\w-]+`/.test(text) || codeMarks(text).some(({ code }) => LINT_IDS.has(code) || TEST_FILE.test(code) || code === 'agent-check')

/** Whether a rule is left to review: none of its lines (paragraph texts) names a check. */
export const byReview = (paragraphs) => !paragraphs.some(namesCheck)
