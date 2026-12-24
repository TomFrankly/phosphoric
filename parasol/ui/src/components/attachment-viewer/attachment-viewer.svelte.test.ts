// AttachmentViewer: a file drawn by what its bytes are, never by its name. A page shows as its
// source and opens in a tab as text; a scripted SVG is cleaned; a program is a download only.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import AttachmentViewer from './attachment-viewer.svelte'
import { showFileUrl } from './shown'

const PAGE = '<!doctype html><h1>Pay now</h1><script>parent.ran = 1</script>'
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" onload="parent.ran=1"><script>parent.ran=1</script><rect width="4" height="4"/><foreignObject><iframe src="https://example.com"></iframe></foreignObject></svg>'
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])

const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'

/** Every blob given an object URL, by its URL, and every URL revoked. */
const made = new Map<string, Blob>()
const revoked: string[] = []
const read = (blob: Blob) =>
	new Promise<string>((resolve) => {
		const r = new FileReader()
		r.onload = () => resolve(r.result as string)
		r.readAsText(blob)
	})

beforeEach(() => {
	made.clear()
	revoked.length = 0
	URL.createObjectURL = (b: Blob | MediaSource) => {
		const url = `blob:test/${made.size + 1}`
		made.set(url, b as Blob)
		return url
	}
	URL.revokeObjectURL = (u: string) => void revoked.push(u)
})
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
})

const viewer = (container: HTMLElement) => container.querySelector<HTMLElement>('.parasol-attachment')!

describe('AttachmentViewer', () => {
	it('shows an HTML page as its source, and opens it in a tab as text', async () => {
		const open = vi.spyOn(window, 'open').mockImplementation(() => null)
		const { container } = render(AttachmentViewer, { file: new Blob([PAGE], { type: 'text/html' }), name: 'Invoice.html' })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('text'))
		expect(container.querySelector('pre')!.textContent).toBe(PAGE)
		expect(container.querySelector('h1')).toBeNull()
		await fireEvent.click(screen.getByRole('button', { name: 'Open in New Tab' }))
		const url = open.mock.calls[0][0] as string
		expect(made.get(url)!.type).toBe('text/plain;charset=utf-8')
	})

	it('shows a page named as a picture or a PDF as text, never as one', async () => {
		for (const name of ['Photo.png', 'Report.pdf']) {
			const { container } = render(AttachmentViewer, { file: new Blob([PAGE], { type: 'image/png' }), name })
			await waitFor(() => expect(viewer(container).dataset.show).toBe('text'))
			expect(container.querySelector('img, iframe')).toBeNull()
			cleanup()
		}
	})

	it('cleans a scripted SVG before it shows', async () => {
		const { container } = render(AttachmentViewer, { file: new Blob([SVG], { type: 'image/svg+xml' }), name: 'Drawing.svg' })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('svg'))
		const src = container.querySelector('img')!.getAttribute('src')!
		const shown = made.get(src)!
		expect(shown.type).toBe('image/svg+xml')
		const text = await read(shown)
		expect(text).toContain('<rect')
		expect(text).not.toMatch(/script|onload|foreignObject|iframe/i)
	})

	it('shows a picture, with Open in New Tab', async () => {
		const { container } = render(AttachmentViewer, { file: new Blob([PNG]), name: 'photo' })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('image'))
		expect(made.get(container.querySelector('img')!.getAttribute('src')!)!.type).toBe('image/png')
		expect(screen.getByRole('button', { name: 'Open in New Tab' })).toBeInTheDocument()
	})

	it('offers a program only as a download, of its own bytes', async () => {
		const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
		const { container } = render(AttachmentViewer, { file: new Blob(['MZ\u0090\u0000\u0003']), name: 'Setup.exe' })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('file'))
		expect(screen.queryByRole('button', { name: 'Open in New Tab' })).toBeNull()
		expect(screen.getByText('EXE file · 6 bytes')).toBeInTheDocument()
		await fireEvent.click(screen.getByRole('button', { name: 'Download' }))
		const a = click.mock.instances[0] as unknown as HTMLAnchorElement
		expect(a.download).toBe('Setup.exe')
		expect(made.get(a.getAttribute('href')!)!.type).toBe('application/octet-stream')
	})

	it('says when a long text file shows only its start', async () => {
		const { container } = render(AttachmentViewer, { file: new Blob(['one\ntwo\nthree\nfour\n']), name: 'build.log', previewBytes: 9 })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('text'))
		expect(container.querySelector('pre')!.textContent).toBe('one\ntwo\n')
		expect(screen.getByText('Showing the start of the file. Download it to see the rest.')).toBeInTheDocument()
	})

	it('draws a file shown by showFileUrl from its URL, and never revokes it', async () => {
		const shown = await showFileUrl(new Blob([PNG]), 'photo.png')
		const { container, unmount } = render(AttachmentViewer, { shown, name: 'photo.png' })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('image'))
		expect(container.querySelector('img')!.getAttribute('src')).toBe(shown.url)
		expect(made.size).toBe(1)
		unmount()
		expect(revoked).not.toContain(shown.url)
	})

	it('still draws from the URL when the app keeps the shown file in $state', async () => {
		const shown = await showFileUrl(new Blob([PNG]), 'photo.png')
		const props = $state({ shown: null as typeof shown | null, name: 'photo.png' })
		props.shown = shown
		const { container } = render(AttachmentViewer, props)
		await waitFor(() => expect(viewer(container).dataset.show).toBe('image'))
		expect(container.querySelector('img')!.getAttribute('src')).toBe(shown.url)
		expect(made.size).toBe(1)
	})

	it('shows anything else handed to `shown` from its bytes, never from its URL', async () => {
		const forged = { as: 'image' as const, blob: new Blob([PAGE], { type: 'image/png' }), url: 'blob:test/forged' }
		const { container } = render(AttachmentViewer, { shown: forged, name: 'Photo.png' })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('text'))
		expect(container.querySelector('img, iframe')).toBeNull()
		expect(container.querySelector('pre')!.textContent).toBe(PAGE)
		const open = vi.spyOn(window, 'open').mockImplementation(() => null)
		await fireEvent.click(screen.getByRole('button', { name: 'Open in New Tab' }))
		const url = open.mock.calls[0][0] as string
		expect(url).not.toBe('blob:test/forged')
		expect(made.get(url)!.type).toBe('text/plain;charset=utf-8')
	})

	it('with actions="fallback", has Download only under text and other files', async () => {
		const { container } = render(AttachmentViewer, { file: new Blob([PNG]), name: 'photo.png', actions: 'fallback' })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('image'))
		expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
		cleanup()
		const other = render(AttachmentViewer, { file: new Blob(['MZ\u0090\u0000\u0003']), name: 'Setup.exe', actions: 'fallback' })
		await waitFor(() => expect(viewer(other.container).dataset.show).toBe('file'))
		expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument()
	})

	it('names a file that can’t show with its own label and icon', async () => {
		const { container } = render(AttachmentViewer, { file: new Blob(['PK\u0003\u0004 slides']), name: 'Plan.key', label: 'Keynote deck', icon: 'lucide:presentation' })
		await waitFor(() => expect(viewer(container).dataset.show).toBe('file'))
		expect(screen.getByText(/^Keynote deck · /)).toBeInTheDocument()
	})

	it('says why it couldn’t open a file: the app’s reason, or the read error', async () => {
		render(AttachmentViewer, { file: null, name: 'Notes.txt', error: 'The folder was moved.' })
		expect(screen.getByText('Couldn’t open Notes.txt')).toBeInTheDocument()
		expect(screen.getByTestId('attachment-error')).toHaveTextContent('The folder was moved.')
		cleanup()
		// Its start reads (so it sniffs as text), then the rest can't: the folder went away under it.
		const broken = new Blob(['hello\n'], { type: 'text/plain;charset=utf-8' })
		const slice = broken.slice.bind(broken)
		let reads = 0
		broken.slice = (...args: Parameters<Blob['slice']>) =>
			reads++ === 0 ? slice(...args) : ({ arrayBuffer: () => Promise.reject(new Error('The file couldn’t be read.')) } as unknown as Blob)
		render(AttachmentViewer, { file: broken, name: 'Gone.txt' })
		await waitFor(() => expect(screen.getByTestId('attachment-error')).toHaveTextContent('The file couldn’t be read.'))
	})

	it('reports a picture’s size and a video’s size and length', async () => {
		const onfacts = vi.fn()
		const { container } = render(AttachmentViewer, { file: new Blob([PNG]), name: 'photo.png', onfacts })
		await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
		const img = container.querySelector('img')!
		Object.defineProperties(img, { naturalWidth: { value: 640 }, naturalHeight: { value: 480 } })
		await fireEvent.load(img)
		expect(onfacts).toHaveBeenLastCalledWith({ width: 640, height: 480 })
		cleanup()
		const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0])
		const clip = render(AttachmentViewer, { file: new Blob([mp4]), name: 'clip.mp4', onfacts })
		await waitFor(() => expect(clip.container.querySelector('video')).not.toBeNull())
		const video = clip.container.querySelector('video')!
		Object.defineProperties(video, { videoWidth: { value: 1920 }, videoHeight: { value: 1080 }, duration: { value: 12.5 } })
		await fireEvent.loadedMetadata(video)
		expect(onfacts).toHaveBeenLastCalledWith({ width: 1920, height: 1080, duration: 12.5 })
	})

	it('keeps PDFs open with `keep`: going back shows the same frame at once, and the least used goes', async () => {
		const a = new Blob([PDF])
		const b = new Blob([PDF])
		const c = new Blob([PDF])
		const props = $state({ file: a as Blob, name: 'A.pdf', keep: 2 })
		const { container } = render(AttachmentViewer, props)
		await waitFor(() => expect(viewer(container).dataset.show).toBe('pdf'))
		const first = container.querySelector<HTMLIFrameElement>('iframe:not([data-off])')!
		expect(first.title).toBe('A.pdf')
		props.file = new Blob(['some notes\n'])
		props.name = 'notes.txt'
		await waitFor(() => expect(viewer(container).dataset.show).toBe('text'))
		expect(first.isConnected).toBe(true)
		expect(first.hasAttribute('data-off')).toBe(true)
		expect(first.inert).toBe(true)
		const urls = made.size
		props.file = a
		props.name = 'A.pdf'
		await waitFor(() => expect(viewer(container).dataset.show).toBe('pdf'))
		expect(container.querySelector('iframe:not([data-off])')).toBe(first)
		expect(made.size).toBe(urls)
		props.file = b
		props.name = 'B.pdf'
		await waitFor(() => expect(container.querySelector('iframe:not([data-off])')?.getAttribute('title')).toBe('B.pdf'))
		props.file = c
		props.name = 'C.pdf'
		await waitFor(() => expect(container.querySelector('iframe:not([data-off])')?.getAttribute('title')).toBe('C.pdf'))
		expect(container.querySelectorAll('iframe')).toHaveLength(2)
		expect(first.isConnected).toBe(false)
		expect(revoked).toContain(first.getAttribute('src'))
	})

	it('without `keep`, a PDF has one frame that goes with it, as before', async () => {
		const props = $state({ file: new Blob([PDF]) as Blob, name: 'A.pdf' })
		const { container } = render(AttachmentViewer, props)
		await waitFor(() => expect(viewer(container).dataset.show).toBe('pdf'))
		const src = container.querySelector('iframe')!.getAttribute('src')!
		props.file = new Blob(['notes\n'])
		await waitFor(() => expect(viewer(container).dataset.show).toBe('text'))
		expect(container.querySelector('iframe')).toBeNull()
		expect(revoked).toContain(src)
	})
})
