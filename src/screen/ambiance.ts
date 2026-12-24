/**
 * The sound of the room: the ballasts of its fluorescent lights, and the monitor's own hum. Both come from the
 * mains, so they are worked out here: overtones of 60 Hz, some noise in time with them, and a slow drift.
 */
export type Hum = 'lights' | 'monitor'

const RATE = 44100
const SECONDS = 10
/** One turn of 60 Hz is a whole number of samples, so its overtones need working out for one turn only. */
const TURN = RATE / 60
/** A tube set's line frequency, which some people can hear as a faint whine. */
const LINES = 15734

function seeded(seed: number) {
	let a = seed
	return () => {
		a = (a + 0x6d2b79f5) | 0
		let t = Math.imul(a ^ (a >>> 15), 1 | a)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/** How loud each overtone of 60 Hz is. */
const overtone: Record<Hum, (n: number) => number> = {
	// A ballast's iron moves twice a turn, and its case buzzes along between two and four kilohertz.
	lights: (n) => (n % 2 ? 0.03 / n : [0, 0.42, 0.3, 0.34, 0.15, 0.22, 0.1, 0.13][n / 2] ?? 0.55 / n + 0.045 * Math.exp(-(((n * 60 - 2900) / 900) ** 2))),
	monitor: (n) => [0, 0.34, 0.5, 0.2, 0.17, 0.1, 0.09, 0.05, 0.05][n] ?? 0.25 / (n * n),
}

/** Ten seconds that join up with themselves. */
export function hum(kind: Hum): Float32Array<ArrayBuffer> {
	const random = seeded(kind === 'lights' ? 11 : 29)
	const turn = new Float32Array(TURN)
	for (let n = 1; n <= (kind === 'lights' ? 110 : 24); n++) {
		const loud = overtone[kind](n)
		const from = random() * Math.PI * 2
		for (let i = 0; i < TURN; i++) turn[i] += loud * Math.sin((2 * Math.PI * n * i) / TURN + from)
	}
	const out = new Float32Array(RATE * SECONDS)
	const join = RATE / 2
	const noise = new Float32Array(out.length + join)
	let slow = 0
	for (let i = 0; i < noise.length; i++) {
		const white = random() * 2 - 1
		slow += (white - slow) * (kind === 'lights' ? 0.5 : 0.045)
		noise[i] = kind === 'lights' ? white - slow : slow
	}
	const cycle = (2 * Math.PI) / out.length
	for (let i = 0; i < out.length; i++) {
		// The end of the noise fades into what comes before its start.
		const t = i / join
		const hiss = t < 1 ? noise[i] * Math.sqrt(t) + noise[out.length + i] * Math.sqrt(1 - t) : noise[i]
		const drift = 1 + 0.05 * Math.sin(cycle * 2 * i) + 0.035 * Math.sin(cycle * 7 * i + 1) + 0.02 * Math.sin(cycle * 19 * i + 2)
		const beat = kind === 'lights' ? 0.1 * Math.sin((2 * Math.PI * i) / TURN) ** 6 : 0.55
		out[i] = turn[i % TURN] * drift + hiss * beat
		if (kind === 'monitor') out[i] += 0.02 * Math.sin((2 * Math.PI * LINES * i) / RATE)
	}
	const loud = Math.sqrt(out.reduce((sum, v) => sum + v * v, 0) / out.length)
	return out.map((v) => (v * 0.12) / loud)
}

/** Two fittings, one to each side and not quite in step, so they beat slowly. The monitor is straight ahead. */
const PLACES: Record<Hum, { side: number; rate: number; from: number }[]> = {
	lights: [{ side: -0.55, rate: 1, from: 0 }, { side: 0.6, rate: 1.0006, from: 3.7 }],
	monitor: [{ side: 0, rate: 1, from: 0 }],
}

export class Ambiance {
	#audio: AudioContext | null = null
	#levels: Partial<Record<Hum, GainNode>> = {}

	#start(): AudioContext {
		if (this.#audio) return this.#audio
		const audio = new AudioContext()
		for (const kind of ['lights', 'monitor'] as const) {
			const wave = hum(kind)
			const buffer = audio.createBuffer(1, wave.length, RATE)
			buffer.copyToChannel(wave, 0)
			const level = audio.createGain()
			level.gain.value = 0
			level.connect(audio.destination)
			// The lights are up at the ceiling: the room takes the edge off them.
			const far = audio.createBiquadFilter()
			far.type = 'lowpass'
			far.frequency.value = kind === 'lights' ? 5200 : 20000
			far.connect(level)
			for (const { side, rate, from } of PLACES[kind]) {
				const source = audio.createBufferSource()
				source.buffer = buffer
				source.loop = true
				source.playbackRate.value = rate
				const pan = audio.createStereoPanner()
				pan.pan.value = side
				source.connect(pan).connect(far)
				source.start(0, from)
			}
			this.#levels[kind] = level
		}
		return (this.#audio = audio)
	}

	/** Sets how loud each is, from 0 to 1. Nothing is made until one of them is to be heard. */
	set(levels: Record<Hum, number>): void {
		const silent = !levels.lights && !levels.monitor
		if (silent && !this.#audio) return
		// Before anyone has pressed anything the browser wouldn't play it, and would complain.
		if (!this.#audio && !navigator.userActivation?.hasBeenActive && navigator.userActivation) return
		const audio = this.#start()
		if (!silent && audio.state !== 'running') void audio.resume()
		for (const kind of ['lights', 'monitor'] as const) this.#levels[kind]!.gain.setTargetAtTime(levels[kind] ** 2, audio.currentTime, 0.12)
	}
}
