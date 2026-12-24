// Combobox `trigger="select"`: the kit Select's own trigger, so a dropdown with a search looks
// like one without: the same classes and size, the placeholder's color while nothing's chosen.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './SelectTriggerFixture.test.svelte'
import { setKitHost } from '../../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })
afterEach(cleanup)

const option = (name: string) => [...document.querySelectorAll<HTMLElement>('[role=option]')].find((o) => o.textContent?.trim() === name)

const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}

describe('Combobox trigger="select"', () => {
	it('has Select.Trigger’s classes and size, and shows the placeholder until a row is picked', async () => {
		render(Fixture)
		const trigger = screen.getByTestId('country')
		const plain = screen.getByTestId('plain')
		expect(trigger.tagName).toBe('BUTTON')
		expect(trigger.getAttribute('aria-label')).toBe('Country')
		expect(trigger.className).toBe(plain.className)
		expect(trigger.dataset.size).toBe('sm')
		expect(trigger.hasAttribute('data-placeholder')).toBe(true)
		expect(trigger.textContent?.trim()).toBe('Pick a country')
		expect(trigger.querySelector('[data-slot=select-value]')).not.toBeNull()

		await fireEvent.click(trigger)
		await settle()
		const search = document.querySelector<HTMLInputElement>('input[role=combobox]')!
		expect(search).not.toBeNull()
		await fireEvent.click(option('Denmark')!)
		await settle()
		expect(trigger.textContent?.trim()).toBe('Denmark')
		expect(trigger.hasAttribute('data-placeholder')).toBe(false)
	})

	it('keeps showing the chosen row while a search hides it', async () => {
		render(Fixture, { picked: 'denmark' })
		const trigger = screen.getByTestId('country')
		expect(trigger.textContent?.trim()).toBe('Denmark')
		await fireEvent.click(trigger)
		await settle()
		const search = document.querySelector<HTMLInputElement>('input[role=combobox]')!
		await fireEvent.input(search, { target: { value: 'jap' } })
		await settle()
		expect(option('Japan')).toBeDefined()
		expect(option('Denmark')).toBeUndefined()
		expect(trigger.textContent?.trim()).toBe('Denmark')
	})
})
