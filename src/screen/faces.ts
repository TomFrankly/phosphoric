/** The typefaces. `scale` brings each to about the size of VT323, whose letters are small for their body. */
export type Face = { id: string; label: string; family: string; scale: number }

export const FACES: Face[] = [
	{ id: 'vt323', label: 'DEC VT320', family: 'VT323', scale: 1 },
	{ id: 'vt220', label: 'DEC VT220', family: 'Glass TTY VT220', scale: 0.84 },
	{ id: '3270', label: 'IBM 3270', family: 'IBM 3270', scale: 0.84 },
	{ id: 'vga', label: 'IBM PC VGA', family: 'IBM VGA', scale: 0.88 },
	{ id: 'mda', label: 'IBM PC MDA', family: 'IBM MDA', scale: 0.88 },
	{ id: 'departure', label: 'Departure Mono', family: 'Departure Mono', scale: 0.7 },
	{ id: 'plex', label: 'IBM Plex Mono', family: 'IBM Plex Mono', scale: 0.75 },
]

/** The typeface by its id, or the one installed on this computer that was named. */
export const faceOf = (id: string, own: string): Face => (id === 'own' && own ? { id, label: own, family: own, scale: 0.75 } : (FACES.find((f) => f.id === id) ?? FACES[0]))

/** As CSS has it. What a face has no letter for comes from the 3270, which has the most. */
export const stackOf = ({ family }: Face) => `${JSON.stringify(family)}, 'IBM 3270', VT323, monospace`

/** Whether this computer has a font by a name: if so, text in it isn't as wide as in every fallback. */
export function installed(name: string): boolean {
	const ctx = document.createElement('canvas').getContext('2d')!
	const width = (font: string) => {
		ctx.font = `40px ${font}`
		return ctx.measureText('mmmiiiWWW.,|01').width
	}
	return ['monospace', 'serif', 'sans-serif'].some((base) => width(`${JSON.stringify(name)}, ${base}`) !== width(base))
}
