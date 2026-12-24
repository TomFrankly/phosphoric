import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import type { Hue } from '@parasolui/tokens/hues'
import { cssColor, cssUrl, hueVar } from './css-value'
import Tag from './components/tag/tag.svelte'
import Meter from './components/meter/meter.svelte'
import { Media } from './components/media'
import BarList from './components/chart/bar-list.svelte'
import Legend from './components/chart/legend.svelte'

afterEach(cleanup)

/** A color from data that closes its declaration and adds its own: over the whole page, with a request out. */
const HOSTILE = 'red); position: fixed; inset: 0; background: url(https://x.invalid/p'
/** The same with no bracket to close, as a color that isn't in a `var(…)` takes it. */
const LOOSE = 'red; position: fixed; background: url(https://x.invalid/p)'

describe('cssColor', () => {
	it('lets colors and gradients through as written', () => {
		for (const c of ['#fa0', 'red', 'rgb(1 2 3 / 50%)', 'var(--parasol-chart-1)', 'color-mix(in oklab, var(--a) 40%, transparent)', 'linear-gradient(90deg, #fff 0%, hsl(200 50% 50%) 100%)']) expect(cssColor(c)).toBe(c)
	})
	it('refuses what would end the declaration, load a file or leave a bracket open', () => {
		for (const c of [HOSTILE, 'red;', 'red}', 'url(//x.invalid)', 'image-set(a 1x)', 'red)', 'rgb(1', 'r\\65 d', '', null, 3]) expect(cssColor(c)).toBeUndefined()
	})
})

it('hueVar draws gray for what is not a hue', () => {
	expect(hueVar('red', 'tint')).toBe('var(--parasol-hue-red-tint)')
	expect(hueVar(HOSTILE)).toBe('var(--parasol-hue-gray)')
})

it('cssUrl keeps the address inside its quotes', () => {
	expect(cssUrl('a"b\\c\nd')).toBe('url("a%22b%5Cc%0Ad")')
})

describe('a hostile color in a row of data', () => {
	const hue = HOSTILE as Hue
	const clean = (container: HTMLElement) => {
		const styles = [...container.querySelectorAll('[style]')].map((e) => e.getAttribute('style')!)
		expect(styles.length).toBeGreaterThan(0)
		for (const s of styles) expect(s).not.toMatch(/position|url\(/)
	}
	it('writes no CSS from a tag, a meter or a picture', () => {
		clean(render(Tag, { label: 'a', hue }).container)
		clean(render(Meter, { label: 'a', value: 1, hue }).container)
		clean(render(Media, { src: '/a.png', alt: '', hue }).container)
	})
	it('writes no CSS from a chart', () => {
		clean(render(BarList, { label: 'a', items: [{ name: 'a', value: 1, color: LOOSE }] }).container)
		clean(render(Legend, { items: [{ name: 'a', color: LOOSE }] }).container)
	})
})
