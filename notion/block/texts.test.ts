import { expect, test, vi } from 'vitest'
import type { Node } from 'prosemirror-model'
import { readNotion } from './notion-text'
import { documentOf, Texts } from './texts'
import { ApiError, type Bodies, type BodyChange } from './types'

const doc = (markdown: string) => documentOf(readNotion(markdown).doc)
/** A page in Notion, and what the screen has of it: `have` is what was read or handed over last. */
function page(start: string) {
	const notion = { text: start, changes: [] as BodyChange[], down: false, hold: null as Promise<void> | null }
	const told: string[] = []
	const changed = vi.fn()
	const texts = new Texts(
		{
			read: async () => ({ markdown: notion.text, truncated: false, warnings: [] }),
			change: async (_, change) => {
				await notion.hold
				if (notion.down) throw new TypeError('Failed to fetch')
				if (change.type === 'replace_content') notion.text = change.replace_content.new_str
				else
					for (const { old_str, new_str } of change.update_content.content_updates) {
						if (notion.text.split(old_str).length !== 2) throw new ApiError('validation_error', 'not found')
						notion.text = notion.text.replace(old_str, () => new_str)
					}
				notion.changes.push(change)
				return { markdown: notion.text, truncated: false, warnings: [] }
			},
			upload: async (file) => `https://upload.invalid/${file.type}`,
		} as Partial<Bodies> as Bodies,
		changed,
		(m) => told.push(m),
	)
	let have: Node
	return {
		notion,
		told,
		changed,
		texts,
		read: async () => (have = await texts.read('p')),
		write: (markdown: string) => {
			const base = have
			have = doc(markdown)
			return texts.save('p', have, base)
		},
		now: async () => texts.written('p', await texts.read('p')),
	}
}

test('sends only what changed', async () => {
	const p = page('One\n\nTwo\n\nThree')
	await p.read()
	await p.write('One\n\n2\n\nThree')
	expect(p.notion.changes).toEqual([{ type: 'update_content', update_content: { content_updates: [{ old_str: 'Two', new_str: '2' }] } }])
	await p.write('One\n\n2\n\nThree')
	expect(p.notion.changes).toHaveLength(1)
	expect(p.changed).not.toHaveBeenCalled()
})

test('joins a change made in Notion in the same moment, and gives it to the screen', async () => {
	const p = page('One\n\nTwo\n\nThree')
	await p.read()
	p.notion.text = 'One!\n\nTwo\n\nThree'
	await p.write('One\n\nTwo\n\n3')
	expect(p.notion.text).toBe('One!\n\nTwo\n\n3')
	await vi.waitFor(() => expect(p.changed).toHaveBeenCalledWith('p'))
	expect(await p.now()).toBe('One!\n\nTwo\n\n3')
	expect(p.told).toEqual([])
})

test('keeps what was written here where both changed the same words, and says so', async () => {
	const p = page('One\n\nTwo')
	await p.read()
	p.notion.text = 'One\n\nTheirs'
	await p.write('One\n\nMine')
	expect(p.notion.text).toContain('Mine')
	expect(p.told).toHaveLength(1)
})

test('takes in a change found by looking, around what is still being written', async () => {
	const p = page('One\n\nTwo')
	await p.read()
	p.notion.text = 'One\n\nTwo\n\nAdded'
	await p.texts.check('p')
	expect(p.changed).toHaveBeenCalledWith('p')
	await p.write('First\n\nTwo')
	expect(p.notion.text).toBe('First\n\nTwo\n\nAdded')
})

test('a save that failed is in the next one', async () => {
	const p = page('One\n\nTwo\n\nThree')
	await p.read()
	p.notion.down = true
	await expect(p.write('1\n\nTwo\n\nThree')).rejects.toThrow('fetch')
	await expect(p.write('1\n\n2\n\nThree')).rejects.toThrow('fetch')
	p.notion.down = false
	await p.write('1\n\n2\n\n3')
	expect(p.notion.text).toBe('1\n\n2\n\n3')
	expect(p.told).toEqual([])
})

test('saves that pile up behind a slow one go as one', async () => {
	const p = page('a')
	await p.read()
	let go = () => {}
	p.notion.hold = new Promise((r) => (go = r))
	const saves = [p.write('ab')]
	await new Promise((r) => setTimeout(r))
	saves.push(p.write('abc'), p.write('abcd'), p.write('abcde'))
	go()
	await Promise.all(saves)
	expect(p.notion.changes).toHaveLength(2)
	expect(p.notion.text).toBe('abcde')
	expect(p.told).toEqual([])
})

test('never deletes a subpage', async () => {
	const sub = '<page url="https://www.notion.so/abc">\nInside\n</page>'
	const p = page(`One\n\n${sub}\n\nTwo`)
	await p.read()
	await p.write('One\n\nTwo')
	expect(p.notion.text).toBe(`One\n\nTwo\n\n${sub}`)
	expect(p.told).toHaveLength(1)
	await vi.waitFor(() => expect(p.changed).toHaveBeenCalled())
})

test('sends a picture once, and never its data', async () => {
	const p = page('One')
	await p.read()
	const picture = '![](data:image/png;base64,AAAA)'
	await p.write(`One\n\n${picture}`)
	expect(p.notion.text).toBe('One\n\n![](https://upload.invalid/image/png)')
	await p.write(`One more\n\n${picture}`)
	expect(p.notion.text).toBe('One more\n\n![](https://upload.invalid/image/png)')
})
