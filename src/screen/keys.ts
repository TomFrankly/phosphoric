/**
 * The sound of a buckling-spring keyboard, worked out here rather than recorded, so there are no files
 * to load. A key going down is two knocks: the spring's click, then the key landing. Coming up it
 * clicks again, more quietly. Each key has a pitch and a place from left to right of its own.
 */

/** A tone that dies away: hertz, loudness, and how long until it is a third as loud, in milliseconds. */
type Tone = [hz: number, loud: number, fade: number]
/** One thing hitting another, `at` milliseconds in: its tones, and a burst of noise (`soft` dulls it, 0 to 1). */
type Knock = { at: number; tones: Tone[]; noise: number; fade: number; soft: number }
export type Kind = 'down' | 'wide' | 'up'

const KNOCKS: Record<Kind, Knock[]> = {
	down: [
		{ at: 0, tones: [[3150, 0.3, 2.6], [4720, 0.24, 1.9], [6400, 0.12, 1.4]], noise: 0.5, fade: 1.1, soft: 0.1 },
		{ at: 9, tones: [[205, 0.5, 15], [430, 0.34, 11], [1010, 0.24, 7], [1680, 0.17, 5], [2380, 0.028, 42], [3440, 0.018, 34]], noise: 0.55, fade: 4, soft: 0.72 },
	],
	wide: [
		{ at: 0, tones: [[2650, 0.26, 2.8], [3900, 0.18, 2]], noise: 0.42, fade: 1.3, soft: 0.2 },
		{ at: 11, tones: [[138, 0.62, 24], [292, 0.42, 17], [690, 0.24, 10], [1240, 0.14, 7], [1900, 0.026, 48]], noise: 0.6, fade: 6, soft: 0.8 },
		// The wire under a long key rattles.
		{ at: 19, tones: [[1450, 0.08, 5], [2900, 0.06, 4]], noise: 0.14, fade: 4, soft: 0.3 },
	],
	up: [
		{ at: 0, tones: [[2750, 0.2, 2.4], [4150, 0.16, 1.8]], noise: 0.3, fade: 1.2, soft: 0.15 },
		{ at: 5, tones: [[560, 0.2, 7], [1320, 0.12, 5]], noise: 0.2, fade: 3, soft: 0.6 },
	],
}
/** How loud each is at its loudest. */
const PEAK: Record<Kind, number> = { down: 0.8, wide: 0.9, up: 0.34 }
const SECONDS = 0.22

/** Random numbers that come out the same for the same seed. */
function seeded(seed: number) {
	let a = seed + 0x6d2b79f5
	return () => {
		a = (a + 0x6d2b79f5) | 0
		let t = Math.imul(a ^ (a >>> 15), 1 | a)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/** The waveform of one keystroke. No two seeds are quite alike, as no two keys are. */
export function strike(kind: Kind, seed: number, rate: number): Float32Array<ArrayBuffer> {
	const random = seeded(seed)
	const out = new Float32Array(Math.ceil(SECONDS * rate))
	for (const { at, tones, noise, fade, soft } of KNOCKS[kind]) {
		const from = Math.round(((at * (0.88 + random() * 0.24)) / 1000) * rate)
		for (const [hz, loud, long] of tones) {
			const w = (2 * Math.PI * hz * (0.96 + random() * 0.08)) / rate
			const gain = loud * (0.8 + random() * 0.4)
			const die = Math.exp(-1000 / (long * rate))
			let level = gain
			for (let i = 0; from + i < out.length && level > 1e-5; i++, level *= die) out[from + i] += Math.sin(w * i) * level
		}
		const die = Math.exp(-1000 / (fade * rate))
		let level = noise
		let dull = 0
		for (let i = 0; from + i < out.length && level > 1e-5; i++, level *= die) {
			dull += (random() * 2 - 1 - dull) * (1 - soft)
			out[from + i] += dull * level
		}
	}
	// The desk and the case answer, very quietly.
	let room = 0
	for (let i = 0; i < out.length; i++) {
		room += (random() * 2 - 1 - room) * 0.16
		out[i] += room * 0.03 * Math.exp(-i / (0.03 * rate)) * Math.min(1, i / (0.012 * rate))
	}
	const peak = out.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
	const tail = 0.03 * rate
	for (let i = 0; i < out.length; i++) out[i] *= (PEAK[kind] / peak) * Math.min(1, (out.length - 1 - i) / tail)
	return out
}

const WIDE = /^(Space|Enter|NumpadEnter|Backspace|Tab|CapsLock|Shift(Left|Right))$/
const BOARD = ['Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace', 'Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash', 'CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter', 'ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight'].map((row) => row.split(' '))

/** Where a key is on the board, from -1 (left) to 1. */
export function placeOf(code: string): number {
	for (const row of BOARD) {
		const at = row.indexOf(code)
		if (at >= 0) return (at / (row.length - 1)) * 2 - 1
	}
	return /^(Arrow|Numpad|Page|Home|End|Delete)/.test(code) ? 1 : 0
}
const pitchOf = (code: string) => 0.94 + (([...code].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7) % 97) / 97) * 0.12

const TAKES = 5

export class KeySounds {
	#audio: AudioContext | null = null
	#takes: Record<Kind, AudioBuffer[]> | null = null
	#last = 0

	/** `volume` is asked at each keystroke: from 0 to 1. */
	constructor(readonly volume: () => number) {}

	/** Browsers allow sound only once someone has pressed something, so it starts with the first key. */
	#start(): AudioContext {
		if (this.#audio) return this.#audio
		const audio = new AudioContext({ latencyHint: 'interactive' })
		const take = (kind: Kind) =>
			Array.from({ length: TAKES }, (_, i) => {
				const wave = strike(kind, i * 101 + kind.length, audio.sampleRate)
				const buffer = audio.createBuffer(1, wave.length, audio.sampleRate)
				buffer.copyToChannel(wave, 0)
				return buffer
			})
		this.#takes = { down: take('down'), wide: take('wide'), up: take('up') }
		return (this.#audio = audio)
	}

	play(code: string, down: boolean) {
		const volume = this.volume()
		if (volume <= 0) return
		try {
			const audio = this.#start()
			if (audio.state !== 'running') void audio.resume()
			const wide = WIDE.test(code)
			// Never the same take twice running.
			this.#last = (this.#last + 1 + Math.floor(Math.random() * (TAKES - 1))) % TAKES
			const source = audio.createBufferSource()
			source.buffer = this.#takes![down ? (wide ? 'wide' : 'down') : 'up'][this.#last]
			source.playbackRate.value = pitchOf(code) * (wide && !down ? 0.82 : 1) * (0.985 + Math.random() * 0.03)
			const gain = audio.createGain()
			// The ear hears loudness by its square, near enough.
			gain.gain.value = volume * volume * (0.82 + Math.random() * 0.18)
			const pan = audio.createStereoPanner()
			pan.pan.value = placeOf(code) * 0.38
			source.connect(gain).connect(pan).connect(audio.destination)
			source.start()
		} catch (e) {
			console.warn('The keyboard can’t be heard.', e)
		}
	}
}
