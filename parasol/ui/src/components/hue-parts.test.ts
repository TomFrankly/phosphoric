// Tag, Meter and Media take a categorical hue (@parasolui/tokens/hues, design rule 40). Media keeps its
// image at `max-width: none`: Tailwind's preflight sets `img { max-width: 100% }`, which pinned a
// scaled image to the box's width and cut it off (item 16 of the kit review).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { HUES } from '@parasolui/tokens/hues'
import Tag from './tag/tag.svelte'
import Meter from './meter/meter.svelte'
import Media from './media/media.svelte'

afterEach(cleanup)

describe('Tag', () => {
	it("draws its hue's text on its tint", () => {
		const { container } = render(Tag, { hue: 'teal', label: 'Design' })
		const tag = container.querySelector<HTMLElement>('.parasol-tag')!
		expect(tag.textContent).toContain('Design')
		expect(tag.style.getPropertyValue('--tag-text')).toBe('var(--parasol-hue-teal-text)')
		expect(tag.style.getPropertyValue('--tag-tint')).toBe('var(--parasol-hue-teal-tint)')
	})
})

describe('Meter', () => {
	it('is a meter with its value and range', () => {
		render(Meter, { value: 84, max: 255, label: 'Speed', hue: 'green' })
		const m = screen.getByRole('meter')
		expect(m.getAttribute('aria-valuenow')).toBe('84')
		expect(m.getAttribute('aria-valuemax')).toBe('255')
	})
})

describe('Media', () => {
	it("takes a hue's tint as its backdrop", () => {
		const { container } = render(Media, { src: 'x.png', alt: 'Cover', hue: 'blue' })
		const box = container.querySelector<HTMLElement>('.parasol-media')!
		expect(box.style.getPropertyValue('--media-backdrop')).toBe('var(--parasol-hue-blue-tint)')
	})

	it('falls back to an icon with the alt text when the image fails', async () => {
		const { container } = render(Media, { src: 'missing.png', alt: 'Cover' })
		await fireEvent.error(container.querySelector('img')!)
		expect(screen.getByRole('img', { name: 'Cover' })).toBeTruthy()
		expect(container.querySelector('img')).toBeNull()
	})

	it("keeps the image's own width (max-width: none, against Tailwind's preflight)", () => {
		const css = readFileSync(join(__dirname, 'media/media.svelte'), 'utf8').split('<style>')[1]
		expect(css).toMatch(/img\s*\{[^}]*max-width:\s*none/)
	})
})

it('there are 18 hues', () => expect(HUES).toHaveLength(18))
