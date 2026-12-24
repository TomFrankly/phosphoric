// AttachmentViewer picture="viewer": a picture shows in the lightbox's viewer, inline in the box,
// from showFile's URL. Its code is fetched only when a picture shows; if it can't load, the
// picture shows as it is.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/svelte'

const viewer = vi.hoisted(() => ({
	created: [] as { box: Element; hooks: unknown; opened: { src: string; alt?: string | null }[]; destroyed: boolean }[],
	fail: false,
}))
vi.mock('../../lightbox/open', () => ({
	openLightbox: () => {},
	preloadLightbox: () => {},
	lightboxCode: () =>
		viewer.fail
			? Promise.reject(new Error('offline'))
			: Promise.resolve({
					createMediaLightbox: (_doc: Document, box: Element, hooks: unknown) => {
						const shown = { box, hooks, opened: [] as { src: string; alt?: string | null }[], destroyed: false }
						viewer.created.push(shown)
						return { open: (i: { src: string; alt?: string | null }) => shown.opened.push(i), close() {}, destroy: () => (shown.destroyed = true) }
					},
				}),
}))

import AttachmentViewer from './attachment-viewer.svelte'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" onload="parent.ran=1"><script>parent.ran=1</script><rect width="4" height="4"/></svg>'
const made = new Map<string, Blob>()
const text = (blob: Blob) =>
	new Promise<string>((resolve) => {
		const r = new FileReader()
		r.onload = () => resolve(r.result as string)
		r.readAsText(blob)
	})

beforeEach(() => {
	made.clear()
	viewer.created.length = 0
	viewer.fail = false
	URL.createObjectURL = (b: Blob | MediaSource) => {
		const url = `blob:test/${made.size + 1}`
		made.set(url, b as Blob)
		return url
	}
	URL.revokeObjectURL = () => {}
})
afterEach(cleanup)

describe('AttachmentViewer picture="viewer"', () => {
	it('opens a picture in the inline viewer, from showFile’s URL, and closes it with the file', async () => {
		const { container, unmount } = render(AttachmentViewer, { file: new Blob([PNG]), name: 'photo.png', picture: 'viewer', actions: 'fallback' })
		await waitFor(() => expect(viewer.created).toHaveLength(1))
		const [shown] = viewer.created
		expect(shown.hooks).toEqual({ inline: true })
		expect(shown.box).toBe(container.querySelector('.parasol-attachment-viewer'))
		expect(shown.opened).toEqual([{ src: expect.stringMatching(/^blob:test\//), alt: 'photo.png' }])
		expect(made.get(shown.opened[0].src)!.type).toBe('image/png')
		expect(container.querySelector('img')).toBeNull()
		expect(container.querySelector('button')).toBeNull()
		unmount()
		expect(shown.destroyed).toBe(true)
	})

	it('gives the viewer a cleaned SVG only', async () => {
		render(AttachmentViewer, { file: new Blob([SVG], { type: 'image/svg+xml' }), name: 'Drawing.svg', picture: 'viewer' })
		await waitFor(() => expect(viewer.created).toHaveLength(1))
		const blob = made.get(viewer.created[0].opened[0].src)!
		expect(blob.type).toBe('image/svg+xml')
		const svg = await text(blob)
		expect(svg).toContain('<rect')
		expect(svg).not.toMatch(/script|onload/i)
	})

	it('shows the picture as it is when the viewer’s code can’t load', async () => {
		viewer.fail = true
		const { container } = render(AttachmentViewer, { file: new Blob([PNG]), name: 'photo.png', picture: 'viewer' })
		await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
		expect(made.get(container.querySelector('img')!.getAttribute('src')!)!.type).toBe('image/png')
	})
})
