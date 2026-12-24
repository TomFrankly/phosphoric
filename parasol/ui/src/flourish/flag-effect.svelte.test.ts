// A host flips flags from an effect (the catalog's flourish examples do). setFlourishFlags
// must not read the flags it writes, or that effect loops (effect_update_depth_exceeded).
import { flushSync } from 'svelte'
import { afterEach, describe, expect, it } from 'vitest'
import { flourishOn, setFlourishFlags } from './flag.svelte'

afterEach(() => setFlourishFlags({}))

describe('setFlourishFlags in an effect', () => {
	it('settles after one run, and the page attribute follows the switch', () => {
		let on = $state(true)
		let runs = 0
		const stop = $effect.root(() => {
			$effect(() => {
				runs++
				setFlourishFlags({ 'press-scale': on })
				return () => setFlourishFlags({})
			})
		})
		flushSync()
		expect(runs).toBe(1)
		expect(document.documentElement.hasAttribute('data-parasol-flourish-off')).toBe(false)
		on = false
		flushSync()
		expect(runs).toBe(2)
		expect(flourishOn('press-scale')).toBe(false)
		expect(document.documentElement.getAttribute('data-parasol-flourish-off')).toBe('press-scale')
		stop()
		expect(document.documentElement.hasAttribute('data-parasol-flourish-off')).toBe(false)
	})
})
