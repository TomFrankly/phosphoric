// ChatMessage: `density` (compact, the default, or roomy for a thread of long replies), and the
// side padding that narrows with the message's own width.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ChatMessage from './ChatMessage.svelte'

afterEach(cleanup)

const source = readFileSync(resolve(__dirname, 'ChatMessage.svelte'), 'utf8')
const msg = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-chat-message]')!

describe('ChatMessage density', () => {
	it('is compact unless asked', () => {
		const { container } = render(ChatMessage, { author: 'Ana', time: '10:42', text: 'Hi' })
		expect(msg(container).dataset.density).toBe('compact')
	})

	it('takes roomy', () => {
		const { container } = render(ChatMessage, { author: 'Ana', time: '10:42', text: 'Hi', density: 'roomy' })
		expect(msg(container).dataset.density).toBe('roomy')
	})

	it('gives a roomy message more room above and around it, from the spacing tokens', () => {
		expect(source).toMatch(/\.chat-msg\[data-density='roomy'\] \{\s*margin-top: var\(--parasol-space-4\)/)
		expect(source).toMatch(/\.chat-msg\[data-density='roomy'\] \.chat-msg-row \{\s*padding-block: var\(--parasol-space-3\)/)
	})
})

describe('ChatMessage width', () => {
	it('is a container, with its content in a row inside it', () => {
		const { container } = render(ChatMessage, { author: 'Ana', time: '10:42', text: 'Hi' })
		const row = msg(container).firstElementChild as HTMLElement
		expect(row.classList.contains('chat-msg-row')).toBe(true)
		expect(row.querySelector('.chat-msg-body')?.textContent).toContain('Hi')
		expect(source).toMatch(/container: parasol-chat-msg \/ inline-size/)
	})

	it('takes less side padding when narrow, and the hover actions follow it', () => {
		expect(source).toMatch(/@container parasol-chat-msg \(max-width: 36em\) \{\s*\.chat-msg-row \{\s*--chat-pad-x: min\(var\(--parasol-page-pad\), var\(--parasol-space-4\)\)/)
		expect(source).toMatch(/\.chat-msg-actions \{[^}]*right: var\(--chat-pad-x\)/)
	})
})

describe('ChatMessage padding', () => {
	it('keeps the page pad unless asked', () => {
		const { container } = render(ChatMessage, { author: 'Ana', time: '10:42', text: 'Hi' })
		expect(msg(container).dataset.padding).toBe('page')
	})

	it('takes tight: a control’s inset at any width', () => {
		const { container } = render(ChatMessage, { author: 'Ana', time: '10:42', text: 'Hi', padding: 'tight' })
		expect(msg(container).dataset.padding).toBe('tight')
		expect(source).toMatch(/\.chat-msg\[data-padding='tight'\] \.chat-msg-row \{\s*--chat-pad-x: var\(--parasol-space-3\)/)
	})
})
