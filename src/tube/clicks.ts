import { decoded } from '../sound'

/** What the monitor's own controls sound like, cut from recordings of real ones (THIRD-PARTY-NOTICES.md). */
/** Where each sound is in case.wav, in seconds: its start and its length. */
export const TAKES = {
	/** The rocker, pressed in and let out. */
	on: [[0, 0.42]],
	off: [[0.44, 0.42]],
	/** The tube coming on: its relay, then static over the glass. */
	warm: [[0.88, 1.15]],
	/** And going off, with the last of its whine. */
	cool: [[2.05, 0.8]],
	/** A phosphor button. */
	button: [
		[2.87, 0.156],
		[3.046, 0.148],
		[3.214, 0.144],
		[3.378, 0.142],
	],
} as const satisfies Record<string, readonly (readonly [number, number])[]>
export type Click = keyof typeof TAKES

/** The switch is heard first, and the tube once the current gets to it. */
const REACHES = 0.07

export class Clicks {
	#audio: AudioContext | null = null
	#ready: Promise<AudioBuffer | null> | null = null
	#take = 0

	/** Gets the recording ready. */
	load(): Promise<AudioBuffer | null> {
		return (this.#ready ??= import('../sounds/case.wav?inline')
			.then((m) => decoded(m.default))
			.catch((e: unknown): null => {
				console.warn('The controls can’t be heard.', e)
				return null
			}))
	}

	power(on: boolean, volume: number): void {
		void this.#play(on ? 'on' : 'off', volume, 0.5)
		void this.#play(on ? 'warm' : 'cool', volume, 0, REACHES)
	}

	button(volume: number): void {
		void this.#play('button', volume * 0.9, 0)
	}

	async #play(click: Click, volume: number, pan: number, after = 0): Promise<void> {
		if (volume <= 0) return
		// Made while the press is being handled: browsers allow sound only then.
		const audio = (this.#audio ??= new AudioContext({ latencyHint: 'interactive' }))
		if (audio.state !== 'running') void audio.resume()
		const recording = await this.load()
		if (!recording) return
		const takes = TAKES[click]
		const [from, long] = takes[this.#take++ % takes.length]
		const source = audio.createBufferSource()
		source.buffer = recording
		source.playbackRate.value = 0.98 + Math.random() * 0.04
		// The ear hears loudness by its square, near enough.
		const gain = new GainNode(audio, { gain: volume * volume })
		source.connect(gain).connect(new StereoPannerNode(audio, { pan })).connect(audio.destination)
		source.start(audio.currentTime + after, from, long)
	}
}
