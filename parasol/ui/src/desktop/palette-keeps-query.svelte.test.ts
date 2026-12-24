// The palette keeps what's typed while the app's lists change under it: a provider
// that reads app state (the open document's actions) made the palette start over when that state
// changed, so text typed while a document was loading was lost.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import CommandPalette from './CommandPalette.svelte'
import { ActionRegistry } from '../actions'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })
afterEach(cleanup)

describe('CommandPalette while the app’s state changes', () => {
	it('keeps the typed text when a provider’s state changes', async () => {
		const app = $state({ doc: 'loading' })
		const actions = new ActionRegistry()
		actions.provide('doc', () => [{ id: 'doc.copy', label: `Copy link to ${app.doc}`, group: 'Document', run: () => {} }])
		render(CommandPalette, { open: true, actions })
		await tick()
		const box = screen.getByRole('combobox') as HTMLInputElement
		await fireEvent.input(box, { target: { value: 'second brain' } })
		await tick()
		app.doc = 'The Ultimate Guide'
		flushSync()
		await tick()
		expect(box.value).toBe('second brain')
	})
})
