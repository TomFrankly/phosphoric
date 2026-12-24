// @vitest-environment node
/** The font weights (../tokens/primitive/type.json): named as Figma and macOS name them, in tokens.css and tokens.ts. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(__dirname, '../generated/tokens.css'), 'utf8')

describe('font weight tokens', () => {
	it('names Regular, Medium, Semi Bold and Bold as their numbers', () => {
		expect(css).toContain('--parasol-font-weight-regular: 400;')
		expect(css).toContain('--parasol-font-weight-medium: 500;')
		expect(css).toContain('--parasol-font-weight-semibold: 600;')
		expect(css).toContain('--parasol-font-weight-bold: 700;')
	})
})
