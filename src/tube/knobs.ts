/** How the monitor is set, kept in this browser. Amounts run from 0 to 1. */
export const PHOSPHORS = ['amber', 'green', 'blue', 'white', 'color'] as const
export type Phosphor = (typeof PHOSPHORS)[number]

/** What the room shows in the glass. The shader knows them by their place here. */
export const SCENES = ['none', 'window', 'blinds', 'office', 'lamp'] as const
export type Scene = (typeof SCENES)[number]

export const AMOUNTS = ['bright', 'glow', 'trail', 'lines', 'curve', 'room', 'mirror', 'volume', 'clicks', 'lights', 'hum', 'lit', 'snow', 'jitter', 'flicker', 'roll'] as const
export type Amount = (typeof AMOUNTS)[number]

export type Knobs = { phosphor: Phosphor; scene: Scene } & Record<Amount, number>

export const DEFAULTS: Readonly<Knobs> = {
	phosphor: 'amber',
	scene: 'window',
	bright: 0.6,
	glow: 0.55,
	trail: 0.3,
	lines: 0.6,
	curve: 0.6,
	room: 0.5,
	mirror: 0.5,
	volume: 0.6,
	clicks: 0.6,
	lights: 0.5,
	hum: 0.4,
	lit: 0.1,
	snow: 0.1,
	jitter: 0.25,
	flicker: 0.2,
	roll: 0.15,
}

const look = (part: Partial<Knobs>): Partial<Knobs> => {
	const { volume: _v, clicks: _c, lights: _l, hum: _h, ...all } = DEFAULTS
	return { ...all, ...part }
}
/** Whole looks to start from. None of them touches the sound. */
export const PRESETS: Record<string, Partial<Knobs>> = {
	Factory: look({}),
	'Green snow': look({ phosphor: 'green', scene: 'none', bright: 0.78, lit: 0.42, snow: 0.55, glow: 0.7, lines: 0.4, roll: 0.35 }),
	'Deep blue': look({ phosphor: 'blue', scene: 'none', lit: 0.92, snow: 0.18, glow: 0.45, lines: 0.75, bright: 0.68 }),
	'Night shift': look({ phosphor: 'green', scene: 'lamp', room: 0.22, mirror: 0.35, glow: 0.75, trail: 0.5 }),
	'Tired tube': look({ scene: 'lamp', bright: 0.5, lit: 0.35, snow: 0.45, jitter: 0.8, flicker: 0.75, roll: 0.8, trail: 0.6 }),
	'Open-plan': look({ phosphor: 'white', scene: 'office', room: 0.6, mirror: 0.65, glow: 0.35 }),
	'Just serviced': look({ bright: 0.65, glow: 0.3, trail: 0, lines: 0.35, lit: 0, snow: 0, jitter: 0, flicker: 0, roll: 0 }),
}
export const presetOf = (knobs: Knobs) => Object.keys(PRESETS).find((name) => Object.entries(PRESETS[name]).every(([k, v]) => knobs[k as keyof Knobs] === v))

const KEY = 'phosphoric:monitor'

export function loadKnobs(): Knobs {
	const knobs: Knobs = { ...DEFAULTS }
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
		if (PHOSPHORS.includes(saved.phosphor)) knobs.phosphor = saved.phosphor
		if (SCENES.includes(saved.scene)) knobs.scene = saved.scene
		for (const name of AMOUNTS) if (Number.isFinite(saved[name])) knobs[name] = Math.min(1, Math.max(0, saved[name]))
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
