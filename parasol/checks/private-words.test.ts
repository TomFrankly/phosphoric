// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findWords, loadWords } from './src/private-words.mjs'

describe('private words', () => {
	it('finds a word on any line, case ignored, and reports its number in the list, not the word', () => {
		expect(findWords('one\nThe Zebra ran\nzebras and yaks', ['zebra', 'yak'])).toEqual([
			{ line: 2, word: 1 },
			{ line: 3, word: 1 },
			{ line: 3, word: 2 },
		])
		expect(findWords('nothing here', ['zebra'])).toEqual([])
	})

	it('reads the env var first, then the file, and skips blanks and # comments', () => {
		const dir = mkdtempSync(join(tmpdir(), 'pw-'))
		const file = join(dir, 'words.txt')
		writeFileSync(file, '# names\nZebra\n\n  yak \n')
		expect(loadWords({ PRIVATE_WORDS: 'Okapi\n' })).toEqual(['okapi'])
		expect(loadWords({ PRIVATE_WORDS_FILE: file })).toEqual(['zebra', 'yak'])
		expect(loadWords({ PRIVATE_WORDS_FILE: join(dir, 'none.txt') })).toBeNull()
	})
})
