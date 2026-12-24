/**
 * The kit's open and close motion:
 * - menus, popovers, Select, Combobox and tooltips run on transitions (motion.css, `.parasol-pop`),
 *   not tw-animate keyframes, so a close mid-open reverses from where the surface is instead of
 *   restarting from the first frame;
 * - reduced motion (the OS setting and setMotion's data-parasol-motion="reduced") crossfades over
 *   --parasol-duration-fade instead of cutting: the tokens zero every other step there, so a rule
 *   that only listened to the media query cut the surface in and out under the app's switch.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { menuMotionClass } from '../components/menu/menu.variants'
import { tooltipMotionClass } from '../components/tooltip/tooltip.variants'

const ui = join(__dirname, '..', '..')
const read = (path: string) => readFileSync(join(ui, path), 'utf8')

describe('floating motion', () => {
	it.each([
		['menus', menuMotionClass],
		['tooltips', tooltipMotionClass],
	])('%s use the transition class, not keyframes', (_, cls) => {
		expect(cls.split(' ')).toContain('parasol-pop')
		expect(cls).not.toMatch(/animate-(in|out)|zoom-|fade-|slide-in|transition-none/)
	})

	it('parasol.css loads motion.css', () => {
		expect(read('styles/parasol.css')).toMatch(/@import '\.\/motion\.css'/)
	})

	it('closes over 70% of the opening step (flourish 4), for tooltips too', () => {
		const css = read('styles/motion.css')
		expect(css).toMatch(/--parasol-pop-out: calc\(var\(--parasol-duration-base\) \* 0\.7\)/)
		expect(read('flourishes/duration-ladder.css')).toMatch(/--parasol-pop-out: calc\(var\(--parasol-duration-fast\) \* 0\.7\)/)
	})
})

/** The declarations of the unlayered rule(s) whose selector includes `marker`. */
function blocksAfter(css: string, marker: string): string {
	const at = css.indexOf(marker)
	expect(at, `no rule for ${marker}`).toBeGreaterThan(-1)
	return css.slice(at, css.indexOf('}', css.indexOf('{', at)) + 1)
}

describe('reduced motion crossfades', () => {
	it.each([
		['styles/motion.css', ':root[data-parasol-motion=\'reduced\'] .parasol-pop', /--parasol-pop-in: var\(--parasol-duration-fade\)/],
		[
			'styles/motion.css',
			":root[data-parasol-motion='reduced'] :is([data-slot='dialog-content'], [data-slot='dialog-overlay'])",
			/animation-duration: var\(--parasol-duration-fade\)/,
		],
		['src/components/dialog/dialog-surface.css', ":root[data-parasol-motion='reduced'] [data-slot][data-parasol-surface]", /--parasol-modal-duration: var\(--parasol-duration-fade\)/],
		// The standalone lightbox (no tokens.css) names the fade --media-lightbox-fade, which is --parasol-duration-fade with a fallback.
		['src/lightbox/lightbox.css', ":root[data-parasol-motion='reduced'] .media-lightbox {", /transition: opacity var\(--media-lightbox-fade\)/],
	])('%s fades under setMotion(\'reduced\') too', (file, marker, rule) => {
		expect(blocksAfter(read(file), marker)).toMatch(rule)
	})

	it("the lightbox's fade is still --parasol-duration-fade when the tokens are loaded", () => {
		expect(read('src/lightbox/lightbox.css')).toMatch(/--media-lightbox-fade: var\(--parasol-duration-fade, \d+ms\)/)
	})

	it('the reduced rules sit outside every layer, so a flourish or theme cannot put movement back', () => {
		const css = read('styles/motion.css')
		const layerEnd = css.lastIndexOf('\n}\n', css.indexOf('@media (prefers-reduced-motion: reduce)'))
		expect(css.indexOf('@layer')).toBeLessThan(layerEnd)
		expect(css.slice(layerEnd).includes('@layer')).toBe(false)
	})

	it('nothing stops the spinners: no reduced rule names animate-spin', () => {
		for (const file of ['styles/motion.css', 'styles/kit.css']) {
			expect(read(file)).not.toMatch(/reduced[^}]*animate-spin/)
		}
	})
})
