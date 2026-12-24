/**
 * Private words: names a public repo must never contain, kept out of the repo itself.
 *
 * The list comes from the `PRIVATE_WORDS` environment variable (one word or phrase a line; CI sets
 * it from a repository secret) or, on a laptop, from a file outside the repo
 * (`PRIVATE_WORDS_FILE`, else `~/.config/private-words.txt`, shared by every public repo). Writing the list
 * into a check would publish it, so a finding names the file, the line and the word's number in
 * the list, never the word.
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** The words, lowercased, from the env var or the local file; null when neither is set. */
export function loadWords(env = process.env) {
	const fromFile = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null)
	const text = env.PRIVATE_WORDS || fromFile(env.PRIVATE_WORDS_FILE || join(homedir(), '.config', 'private-words.txt'))
	if (!text) return null
	return text
		.split(/\r?\n/)
		.map((w) => w.trim().toLowerCase())
		.filter((w) => w && !w.startsWith('#'))
}

/** Every line of `text` holding one of `words` (case ignored), as `{ line, word }` with `word` the list number (1-based). */
export function findWords(text, words) {
	const out = []
	text.split('\n').forEach((line, i) => {
		const lower = line.toLowerCase()
		words.forEach((w, n) => {
			if (lower.includes(w)) out.push({ line: i + 1, word: n + 1 })
		})
	})
	return out
}
