// The JSON a page editor hands back is known again when it comes back through the app's deep
// state (closing a typed-in page once read its whole JSON through a state proxy).
import { describe, expect, it } from 'vitest'
import { schema } from '../presets/page'
import { docJSON } from './read'
import { handedDoc, handedRaw, markHanded } from './handed'

const doc = schema.node('doc', null, [schema.node('paragraph', { id: 'a' }, [schema.text('Hello')])])

describe('handed JSON', () => {
	it('comes back plain from a deep state proxy, with the document it was made from', () => {
		const json = markHanded(docJSON(doc), doc)
		const bodies = $state<Record<string, unknown>>({})
		bodies.row = json
		const back = bodies.row
		expect(back).not.toBe(json) // a proxy
		expect(handedRaw(back)).toBe(json)
		expect(handedDoc(handedRaw(back))).toBe(doc)
	})

	it('saves the same: the mark is not part of the JSON', () => {
		const plain = docJSON(doc)
		const json = markHanded(docJSON(doc), doc)
		expect(JSON.stringify(json)).toBe(JSON.stringify(plain))
		expect(structuredClone(json)).toEqual(plain)
		expect($state.snapshot(json)).toEqual(plain)
		expect(Object.keys(json)).toEqual(Object.keys(plain))
	})

	it('knows nothing of JSON it never handed', () => {
		const bodies = $state<Record<string, unknown>>({ row: docJSON(doc) })
		expect(handedRaw(bodies.row)).toBeUndefined()
		expect(handedRaw(null)).toBeUndefined()
		expect(handedDoc(undefined)).toBeUndefined()
	})
})
