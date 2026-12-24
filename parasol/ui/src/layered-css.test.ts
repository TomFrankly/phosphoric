/**
 * The dialog's and drawer's stylesheets declare cascade layers, and a layered stylesheet that
 * arrives after the page has drawn restyles every element on it. So each is an entry of its own
 * (`@parasolui/ui/dialog/surface.css`, `@parasolui/ui/drawer/drawer.css`) that a page loading its
 * dialogs later imports with its first stylesheet: the entry must be the very file the component
 * imports, or the page loads the styles twice and the late copy still restyles everything.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ui = join(__dirname, '..')
const read = (path: string) => readFileSync(join(ui, path), 'utf8')
const exports: Record<string, string> = JSON.parse(read('package.json')).exports

describe('layered stylesheets a page can load first', () => {
	it.each([
		['./dialog/surface.css', './src/components/dialog/dialog-surface.css', 'src/components/dialog/dialog-card-content.svelte', './dialog-surface.css'],
		['./drawer/drawer.css', './src/components/drawer/drawer.css', 'src/components/drawer/drawer-content.svelte', './drawer.css'],
	])('%s is the file the component imports, and it declares layers', (entry, file, component, imported) => {
		expect(exports[entry]).toBe(file)
		expect(read(component)).toContain(`import '${imported}'`)
		expect(read(file)).toMatch(/@layer\b/)
	})
})
