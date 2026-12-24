/**
 * The sound of a mechanical keyboard, from recordings of real ones (THIRD-PARTY-NOTICES.md). Each board is
 * one file of takes, SLOT seconds apart: keys going down, then the long keys, then keys coming up.
 */
export const BOARDS = {
	buckling: { label: 'IBM buckling spring', down: 6, wide: 3, up: 5, load: () => import('../sounds/buckling.wav?inline') },
	blue: { label: 'Cherry MX Blue', down: 6, wide: 3, up: 5, load: () => import('../sounds/blue.wav?inline') },
	brown: { label: 'Cherry MX Brown', down: 1, wide: 0, up: 1, load: () => import('../sounds/brown.wav?inline') },
} as const
export type Board = keyof typeof BOARDS
export type Kind = 'down' | 'wide' | 'up'

const SLOT = 0.125
const RATE = 44100

/** Which takes a board has for a kind of stroke: the first, and how many. */
export function takesOf(board: Board, kind: Kind): { from: number; count: number } {
	const { down, wide, up } = BOARDS[board]
	if (kind === 'up') return { from: down + wide, count: up }
	return kind === 'wide' && wide ? { from: down, count: wide } : { from: 0, count: down }
}

const WIDE = /^(Space|Enter|NumpadEnter|Backspace|Tab|CapsLock|Shift(Left|Right))$/
const ROWS = ['Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace', 'Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash', 'CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter', 'ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight'].map((row) => row.split(' '))

/** Where a key is on the board, from -1 (left) to 1. */
export function placeOf(code: string): number {
	for (const row of ROWS) {
		const at = row.indexOf(code)
		if (at >= 0) return (at / (row.length - 1)) * 2 - 1
	}
	return /^(Arrow|Numpad|Page|Home|End|Delete)/.test(code) ? 1 : 0
}
/** Each key is a little higher or lower than the next, and always the same. */
const pitchOf = (code: string) => 0.95 + (([...code].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7) % 97) / 97) * 0.1

export class KeySounds {
	#audio: AudioContext | null = null
	#boards = new Map<Board, Promise<void>>()
	#ready = new Map<Board, AudioBuffer>()
	#last = 0

	/** Gets a board's recording ready, so that its first key is heard. */
	load(board: Board): Promise<void> {
		let loading = this.#boards.get(board)
		if (!loading) {
			loading = (async () => {
				const { default: url } = await BOARDS[board].load()
				const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
				this.#ready.set(board, await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes.buffer))
			})().catch((e) => console.warn('The keyboard can’t be heard.', e))
			this.#boards.set(board, loading)
		}
		return loading
	}

	/** Browsers allow sound only once someone has pressed something, so the context starts with a key. */
	play(board: Board, volume: number, code: string, down: boolean): void {
		const recording = this.#ready.get(board)
		if (!recording) return void this.load(board)
		if (volume <= 0) return
		const audio = (this.#audio ??= new AudioContext({ latencyHint: 'interactive' }))
		if (audio.state !== 'running') void audio.resume()
		const wide = WIDE.test(code)
		const { from, count } = takesOf(board, down ? (wide ? 'wide' : 'down') : 'up')
		// Never the same take twice running, where there is more than one.
		this.#last += 1 + Math.floor(Math.random() * Math.max(1, count - 1))
		const source = audio.createBufferSource()
		source.buffer = recording
		source.playbackRate.value = pitchOf(code) * (wide && !(down && BOARDS[board].wide) ? 0.86 : 1) * (0.985 + Math.random() * 0.03)
		const gain = audio.createGain()
		// The ear hears loudness by its square, near enough.
		gain.gain.value = volume * volume * (0.85 + Math.random() * 0.15)
		const pan = audio.createStereoPanner()
		pan.pan.value = placeOf(code) * 0.38
		source.connect(gain).connect(pan).connect(audio.destination)
		source.start(0, (from + (this.#last % count)) * SLOT, SLOT)
	}
}
