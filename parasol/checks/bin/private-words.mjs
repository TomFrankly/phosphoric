#!/usr/bin/env node
// Fails when a tracked file contains a private word (packages/checks/src/private-words.mjs has where the list comes from).
// Prints each file and line, never the word. With no list available (a fork's pull request, a contributor's machine), it skips.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { findWords, loadWords } from '../src/private-words.mjs'

const repo = resolve(execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim())
const words = loadWords()
if (!words) {
	console.log('private-words: no list (PRIVATE_WORDS or ~/.config/private-words.txt), skipped.')
	process.exit(0)
}
const files = execFileSync('git', ['ls-files', '-z'], { cwd: repo, maxBuffer: 1 << 26 }).toString().split('\0').filter(Boolean)
const findings = []
for (const rel of files) {
	let text
	try {
		const buf = readFileSync(join(repo, rel))
		if (buf.includes(0)) continue
		text = buf.toString('utf8')
	} catch {
		continue
	}
	for (const f of findWords(text, words)) findings.push(`${rel}:${f.line}  word ${f.word} of the list`)
	for (const f of findWords(rel, words)) findings.push(`${rel}  (its path)  word ${f.word} of the list`)
}
if (findings.length) {
	console.error(`private-words: ${findings.length} finding${findings.length > 1 ? 's' : ''}. Reword each so it names none of the private words.`)
	for (const f of findings) console.error(`  ${f}`)
	process.exit(1)
}
console.log(`private-words: ${files.length} files, none holds a private word.`)
