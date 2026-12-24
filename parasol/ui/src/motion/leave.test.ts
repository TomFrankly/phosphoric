// leaveMenu (leave.ts): a menu that unmounts plays the kit exit on an inert ghost, or nothing.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { leaveMenu, menuLeaveMs } from './leave'
import { EXIT_FACTOR } from './travel'

function menu(base = '150ms') {
	const wrapper = document.createElement('div')
	wrapper.setAttribute('data-bits-floating-content-wrapper', '')
	const surface = document.createElement('div')
	surface.setAttribute('data-parasol-menu', '')
	surface.setAttribute('data-parasol-context-menu', '')
	surface.setAttribute('role', 'menu')
	surface.id = 'm1'
	surface.style.setProperty('--parasol-duration-base', base)
	surface.innerHTML = '<div role="menuitem" tabindex="-1" data-state="off">Copy</div>'
	wrapper.append(surface)
	document.body.append(wrapper)
	return { wrapper, surface }
}

const noMotion = () => ({ matches: false }) as MediaQueryList

afterEach(() => {
	document.body.innerHTML = ''
	vi.restoreAllMocks()
})

describe('menuLeaveMs', () => {
	it('is 70% of the base step, 0 when the token is 0', () => {
		expect(menuLeaveMs(menu().surface)).toBe(Math.round(150 * EXIT_FACTOR))
		expect(menuLeaveMs(menu('0ms').surface)).toBe(0)
	})
})

describe('leaveMenu', () => {
	it('does nothing without Web Animations or at 0ms', () => {
		const { surface } = menu()
		expect(leaveMenu(surface)).toBeNull() // jsdom has no element.animate
		;(HTMLElement.prototype as any).animate = vi.fn()
		vi.spyOn(window, 'matchMedia').mockImplementation(noMotion)
		try {
			expect(leaveMenu(menu('0ms').surface)).toBeNull()
			expect(document.querySelector('[data-parasol-menu-ghost]')).toBeNull()
		} finally {
			delete (HTMLElement.prototype as any).animate
		}
	})

	it('leaves an inert ghost with no menu markers that plays scale and opacity only', async () => {
		const { surface } = menu()
		let resolve!: () => void
		const finished = new Promise<void>((r) => (resolve = r))
		const animate = vi.fn(() => ({ finished }) as unknown as Animation)
		;(HTMLElement.prototype as any).animate = animate
		vi.spyOn(window, 'matchMedia').mockImplementation(noMotion)
		try {
			expect(leaveMenu(surface)).not.toBeNull()
			const ghost = document.querySelector<HTMLElement>('[data-parasol-menu-ghost]')!
			expect(ghost).not.toBeNull()
			expect(ghost.inert).toBe(true)
			expect(ghost.getAttribute('aria-hidden')).toBe('true')
			expect(ghost.querySelector('[data-parasol-menu], [data-parasol-context-menu], [role], [id], [tabindex], [data-state]')).toBeNull()
			expect(document.querySelectorAll('[data-parasol-menu]')).toHaveLength(1)
			const [frames, opts] = animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions]
			expect(frames.flatMap(Object.keys).sort()).toEqual(['opacity', 'opacity', 'transform', 'transform'])
			expect(frames[1]).toEqual({ opacity: 0, transform: 'scale(0.96)' })
			expect(opts.duration).toBe(Math.round(150 * EXIT_FACTOR))
			resolve()
			await finished
			await Promise.resolve()
			expect(document.querySelector('[data-parasol-menu-ghost]')).toBeNull()
		} finally {
			delete (HTMLElement.prototype as any).animate
		}
	})

	// Reduced motion crossfades instead of cutting. The tokens zero the base step there,
	// so the menu used to vanish; now its ghost fades over the fade step, with no scale.
	it.each([
		['the caller', () => {}, { reduced: true }],
		['setMotion', () => document.documentElement.setAttribute('data-parasol-motion', 'reduced'), {}],
	] as const)('fades out over the fade step, opacity only, when %s asks for reduced motion', (_, setup, opts) => {
		const { surface } = menu('0ms')
		surface.style.setProperty('--parasol-duration-fade', '120ms')
		setup()
		const animate = vi.fn(() => ({ finished: new Promise(() => {}) }) as unknown as Animation)
		;(HTMLElement.prototype as any).animate = animate
		vi.spyOn(window, 'matchMedia').mockImplementation(noMotion)
		try {
			expect(leaveMenu(surface, opts)).not.toBeNull()
			const [frames, o] = animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions]
			expect(frames).toEqual([{ opacity: 1 }, { opacity: 0 }])
			expect(o.duration).toBe(120)
			expect(menuLeaveMs(surface, true)).toBe(120)
		} finally {
			delete (HTMLElement.prototype as any).animate
			document.documentElement.removeAttribute('data-parasol-motion')
		}
	})
})
