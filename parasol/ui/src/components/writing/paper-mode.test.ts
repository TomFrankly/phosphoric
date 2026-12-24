// Paper mode for a page waits for the desk's picture, and the latest turn wins.
import { describe, expect, it } from 'vitest'
import { writingModes, writingSetting } from './setting.svelte'
import { setPaper, togglePaper } from './paper-mode'

describe('setPaper', () => {
	it('with a color desk, Paper mode comes on, and off again', async () => {
		writingSetting.paper.image = null
		await setPaper('pm-paper-1', true)
		expect(writingModes.on('pm-paper-1', 'paper')).toBe(true)
		await togglePaper('pm-paper-1')
		expect(writingModes.on('pm-paper-1', 'paper')).toBe(false)
	})

	it('turned off while it waits for the picture, it stays off', async () => {
		const going = setPaper('pm-paper-2', true)
		void setPaper('pm-paper-2', false)
		await going
		expect(writingModes.on('pm-paper-2', 'paper')).toBe(false)
	})
})
