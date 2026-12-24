// PageEditor's brokenLinks: follows the prop, and the icon's tooltip is the kit's.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import PageEditor from './PageEditor.svelte'
import { shellTipOf } from '@parasolui/ui/desktop'

const PAGE = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Old post', marks: [{ type: 'link', attrs: { href: '/gone/' } }] }] }] }

afterEach(() => cleanup())

describe('PageEditor brokenLinks', () => {
	it('marks the links, follows the prop, and tips the icon with the reason', async () => {
		const r = render(PageEditor, { props: { doc: PAGE, onchange: vi.fn(), brokenLinks: { '/gone/': 'No post at this address' } } })
		flushSync()
		const icon = () => r.container.querySelector('.pm-link-broken-icon') as HTMLElement | null
		expect(icon()).not.toBeNull()
		expect(shellTipOf(icon()!)?.text).toBe('No post at this address')
		await r.rerender({ brokenLinks: null })
		await tick()
		expect(icon()).toBeNull()
	})
})
