// readNode: a document already made is read as its JSON would be, without the round trip.
import { describe, expect, it } from 'vitest'
import { fromMarkdown } from '../markdown'
import { schema } from '../presets/page'
import { readDoc, readNode } from './read'

const MD = '# Title\n\nSome **bold** text.\n\n- one\n- two\n\n> A quote\n\n```js\ncode()\n```\n'

describe('readNode', () => {
	it('gives the document readDoc gives from its JSON, block ids included', () => {
		const node = fromMarkdown(MD, schema)
		const viaJSON = readDoc(schema, node.toJSON())
		const direct = readNode(schema, node)
		expect(direct.readOnly).toBe(false)
		expect(direct.doc.toJSON()).toEqual(viaJSON.doc.toJSON())
	})

	it('reads the same node twice to the same ids', () => {
		const node = fromMarkdown(MD, schema)
		expect(readNode(schema, node).doc.toJSON()).toEqual(readNode(schema, node).doc.toJSON())
	})

	it('never stringifies a page whose blocks all have ids', () => {
		const withIds = readDoc(schema, fromMarkdown(MD, schema).toJSON()).doc
		const toJSON = withIds.toJSON.bind(withIds)
		let calls = 0
		Object.defineProperty(withIds, 'toJSON', { value: () => (calls++, toJSON()) })
		expect(readNode(schema, withIds).doc).toBe(withIds)
		expect(calls).toBe(0)
	})

	it('reads a document of another schema through its JSON', async () => {
		const { pageSchemaWith } = await import('../presets/page')
		const other = pageSchemaWith({ htmlComments: true })
		const node = fromMarkdown('Hello\n', other)
		expect(readNode(schema, node).doc.type.schema).toBe(schema)
		expect(readNode(schema, node).doc.textContent).toBe('Hello')
	})
})
