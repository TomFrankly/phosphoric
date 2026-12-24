// The kit's font: styles/font.css is the one place its files are declared, and parasol.css loads
// it, so a page with both entries asks for each file by one URL and downloads it once.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const styles = resolve(dirname(fileURLToPath(import.meta.url)), '../styles')
const read = (name: string) => readFileSync(resolve(styles, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('styles/font.css', () => {
	it('declares the font, and its files exist', () => {
		const urls = [...read('font.css').matchAll(/url\('([^']+)'\)/g)].map((m) => m[1])
		expect(urls.length).toBeGreaterThan(0)
		for (const url of urls) expect(existsSync(resolve(styles, url)), url).toBe(true)
	})
	it('is the only stylesheet that declares it, and parasol.css loads it', () => {
		const declaring = readdirSync(styles).filter((name) => name.endsWith('.css') && read(name).includes('@font-face'))
		expect(declaring).toEqual(['font.css'])
		expect(read('parasol.css')).toContain("@import './font.css';")
	})
	it('is an entry of the package', () => {
		const pkg = JSON.parse(readFileSync(resolve(styles, '../package.json'), 'utf8'))
		expect(pkg.exports['./styles/font.css']).toBe('./styles/font.css')
	})
})
