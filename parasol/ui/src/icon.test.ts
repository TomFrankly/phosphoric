/**
 * ParasolIcon draws a bundled icon itself, whatever attributes it's given, as the same <svg>
 * Iconify's component draws from the props ParasolIcon hands it; anything Iconify must do itself
 * (an icon still to fetch, flip, rotate, inline, an icon with ids) still goes through Iconify.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, queryAllByRole, render } from '@testing-library/svelte'
import type { Component } from 'svelte'
import { _api, addCollection, addIcon } from '@iconify/svelte'
import base from '../assets/icons/base.json'
import ParasolIcon from './icon.svelte'
import { CopyButton } from './components/copy-button/index'

const iconify = vi.hoisted(() => ({ mounts: 0, Icon: null as unknown as Component<Record<string, unknown>> }))

vi.mock('@iconify/svelte', async (load) => {
	const real = await load<typeof import('@iconify/svelte')>()
	iconify.Icon = real.default as unknown as Component<Record<string, unknown>>
	const Counted = (anchor: unknown, props: unknown) => {
		iconify.mounts++
		return (real.default as unknown as (a: unknown, p: unknown) => unknown)(anchor, props)
	}
	return { ...real, default: Counted }
})

const icons = base as Record<string, { body: string; width?: number; height?: number }>

beforeAll(() => {
	for (const prefix of ['lucide', 'simple-icons']) {
		const set = Object.entries(icons).filter(([name]) => name.startsWith(`${prefix}:`))
		addCollection({ prefix, icons: Object.fromEntries(set.map(([name, data]) => [name.slice(prefix.length + 1), data])) })
	}
	addIcon('test:tall', { body: '<path d="M0 0h12v24H0z"/>', width: 12, height: 24 })
	addIcon('test:gradient', { body: '<defs><linearGradient id="g"/></defs><path fill="url(#g)" d="M0 0h24v24H0z"/>', width: 24, height: 24 })
	// An icon that isn't bundled would be fetched; this keeps it loading.
	_api.setFetch(() => new Promise<Response>(() => {}))
})

afterEach(() => cleanup())

type Props = Record<string, unknown> & { name: string; class?: string; label?: string }

/** The <svg> as a reader of the page sees it: its attributes, classes, drawing and what a screen reader gets. */
function drawn(container: HTMLElement) {
	const elements = [...container.children]
	const svg = container.querySelector('svg')
	if (!svg) return { elements: elements.length }
	const attributes = Object.fromEntries([...svg.attributes].filter((a) => a.name !== 'class').map((a) => [a.name, a.value]))
	const classes = [...svg.classList].sort()
	// Iconify numbers the ids in each copy of an icon that has them.
	const body = [...svg.children].map((child) => child.outerHTML).join('').replace(/iconifySvelte\d+/g, 'iconifySvelte')
	const images: string[] = []
	queryAllByRole(container, 'img', { name: (name) => (images.push(name), true) })
	return { elements: elements.length, attributes, classes, body, images }
}

/** ParasolIcon's props as it hands them to Iconify's component. */
function iconifyProps({ name, class: className = '', label, ...rest }: Props) {
	const klass = name.startsWith('simple-icons:') ? `${className} parasol-brand-icon`.trim() : className
	return { icon: name, class: klass, 'aria-hidden': label ? false : 'true', 'aria-label': label, ...rest }
}

const settle = () => new Promise((done) => setTimeout(done))

async function both(props: Props) {
	iconify.mounts = 0
	const kit = render(ParasolIcon, { props: props as never })
	await settle()
	const kitMounts = iconify.mounts
	const reference = render(iconify.Icon, { props: iconifyProps(props) })
	await settle()
	return { kit: drawn(kit.container), reference: drawn(reference.container), throughIconify: kitMounts > 0 }
}

const drawnByKit: [string, Props][] = [
	['nothing passed', { name: 'lucide:check' }],
	['a class', { name: 'lucide:check', class: 'size-4 parasol-palette-icon' }],
	['a label', { name: 'lucide:check', label: 'Done' }],
	['a class and a label', { name: 'lucide:pin', class: 'pin', label: 'Pinned' }],
	['a brand mark', { name: 'simple-icons:gmail' }],
	['a data- attribute', { name: 'lucide:copy', 'data-copy-icon': 'copy' }],
	['data-icon for Button padding', { name: 'lucide:check', 'data-icon': 'inline-start' }],
	['an empty data- attribute', { name: 'lucide:arrow-up', class: 'size-3', 'data-on': '' }],
	['an undefined data- attribute', { name: 'lucide:arrow-up', 'data-on': undefined }],
	['a data- attribute and a label', { name: 'lucide:check', label: 'Current', 'data-part': 'current' }],
	['aria-hidden="true"', { name: 'lucide:chevron-right', class: 'parasol-crumb-sep', 'aria-hidden': 'true' }],
	['aria-hidden="false"', { name: 'lucide:chevron-right', 'aria-hidden': 'false' }],
	['aria-hidden="true" and a label', { name: 'lucide:check', label: 'Done', 'aria-hidden': 'true' }],
	['aria-label without a label', { name: 'lucide:check', class: 'ml-auto', 'aria-label': 'On' }],
	['aria-label and a label', { name: 'lucide:check', label: 'Done', 'aria-label': 'On' }],
	['aria-hidden="false" and aria-label', { name: 'lucide:check', 'aria-hidden': 'false', 'aria-label': 'On' }],
	['aria-describedby', { name: 'lucide:info', 'aria-describedby': 'tip' }],
	['width and height', { name: 'lucide:copy', width: '14', height: '14' }],
	['a number width', { name: 'lucide:copy', width: 14 }],
	['a width alone on a tall icon', { name: 'test:tall', width: '1.5em' }],
	['a height alone on a tall icon', { name: 'test:tall', height: 18 }],
	['a zero width', { name: 'lucide:copy', width: 0 }],
	['a color', { name: 'lucide:star', color: 'red' }],
	['a style', { name: 'lucide:star', class: 'size-4', style: 'color: var(--parasol-hue-yellow-text); fill: currentColor' }],
	['a style and a color', { name: 'lucide:star', style: 'opacity: 0.5', color: 'red' }],
	['a style ending in ; and a color', { name: 'lucide:star', style: 'opacity: 0.5;', color: 'red' }],
	['an undefined style', { name: 'lucide:star', style: undefined }],
	['every kind at once', { name: 'simple-icons:gmail', class: 'size-4', label: 'Gmail', width: 20, color: 'blue', style: 'opacity: 0.5', 'data-part': 'brand', 'aria-describedby': 'tip' }],
	['other attributes (title, id, hidden, tabindex, role)', { name: 'lucide:check', title: 'Done', id: 'done-icon', hidden: true, tabindex: '-1', role: 'presentation' }],
	['a null class and a data- attribute', { name: 'lucide:check', class: null, 'data-part': 'x' } as unknown as Props],
	['an array class and a data- attribute', { name: 'lucide:check', class: ['a', 'b'], 'data-part': 'x' } as unknown as Props],
	['an object class and a data- attribute', { name: 'lucide:check', class: { a: true }, 'data-part': 'x' } as unknown as Props],
	['a null class on a brand mark and a data- attribute', { name: 'simple-icons:gmail', class: null, 'data-part': 'x' } as unknown as Props],
]

const leftToIconify: [string, Props][] = [
	['flip', { name: 'lucide:chevron-right', flip: 'horizontal' }],
	['rotate', { name: 'lucide:chevron-right', rotate: '90deg' }],
	['inline', { name: 'lucide:check', inline: true }],
	['an icon with ids', { name: 'test:gradient' }],
	['an icon with ids and a data- attribute', { name: 'test:gradient', 'data-part': 'x' }],
	['an icon still to fetch', { name: 'lucide:not-bundled-here', 'data-part': 'x' }],
	['a prefix-name name and a data- attribute', { name: 'lucide-check', 'data-part': 'x' }],
	['a provider name and a data- attribute', { name: '@p:lucide:check', 'data-part': 'x' }],
	['a provider:prefix:name name and a data- attribute', { name: 'p:lucide:check', 'data-part': 'x' }],
]

describe('ParasolIcon', () => {
	it.each(drawnByKit)('draws a bundled icon itself, as Iconify does, given %s', async (_, props) => {
		const { kit, reference, throughIconify } = await both(props)
		expect(throughIconify).toBe(false)
		expect(kit).toEqual(reference)
		expect(kit.elements).toBe(1)
	})

	it.each(leftToIconify)('leaves %s to Iconify, unchanged', async (_, props) => {
		const { kit, reference, throughIconify } = await both(props)
		expect(throughIconify).toBe(true)
		expect(kit).toEqual(reference)
	})

	it('puts each passed attribute on the <svg>', async () => {
		const { container } = render(ParasolIcon, { props: { name: 'lucide:check', 'data-part': 'current', 'aria-describedby': 'tip' } })
		const svg = container.querySelector('svg')!
		expect(svg.getAttribute('data-part')).toBe('current')
		expect(svg.getAttribute('aria-describedby')).toBe('tip')
		expect(container.querySelector('svg[data-part="current"]')).toBe(svg)
	})
})

/** Every node a mount adds, comments (block anchors) and text included. */
function nodesIn(container: HTMLElement) {
	const walker = document.createTreeWalker(container, NodeFilter.SHOW_ALL)
	let count = 0
	while (walker.nextNode()) count++
	return count
}

describe('what a bundled icon costs to mount', () => {
	it('a palette row icon with a data- attribute: one <svg> and its anchor, no Iconify component', async () => {
		iconify.mounts = 0
		const { container } = render(ParasolIcon, { props: { name: 'lucide:check', class: 'parasol-palette-icon', 'data-part': 'current' } })
		await settle()
		const plain = render(ParasolIcon, { props: { name: 'lucide:check', class: 'parasol-palette-icon' } })
		await settle()
		expect(iconify.mounts).toBe(0)
		expect(nodesIn(container)).toBe(nodesIn(plain.container))
	})

	it('a copy button mounts no Iconify component, and its morph still finds its icon', async () => {
		iconify.mounts = 0
		const { container } = render(CopyButton, { text: 'x' })
		await settle()
		expect(container.querySelector('.copy-morph > svg[data-copy-icon="copy"].iconify--lucide')).not.toBeNull()
		expect(iconify.mounts).toBe(0)
	})
})
