/** Where the monitor's knobs are, kept in this browser. All but the phosphor run from 0 to 1. */
import { PHOSPHORS, type Phosphor } from '../surface'

export type Knobs = { phosphor: Phosphor; bright: number; glow: number; trail: number; lines: number; curve: number; room: number; volume: number }

export const DEFAULTS: Readonly<Knobs> = { phosphor: 'amber', bright: 0.6, glow: 0.55, trail: 0.3, lines: 0.6, curve: 0.6, room: 0.5, volume: 0.6 }
const KEY = 'phosphoric:monitor'

export function loadKnobs(): Knobs {
	const knobs: Knobs = { ...DEFAULTS }
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
		if (PHOSPHORS.includes(saved.phosphor)) knobs.phosphor = saved.phosphor
		for (const name of ['bright', 'glow', 'trail', 'lines', 'curve', 'room', 'volume'] as const) if (Number.isFinite(saved[name])) knobs[name] = Math.min(1, Math.max(0, saved[name]))
	} catch {
		// A browser that keeps nothing starts from the factory's settings.
	}
	return knobs
}

export function saveKnobs(knobs: Knobs) {
	try {
		localStorage.setItem(KEY, JSON.stringify(knobs))
	} catch {
		// The knobs still turn; they just aren't remembered.
	}
}
