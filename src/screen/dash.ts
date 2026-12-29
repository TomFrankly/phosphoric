/**
 * The em dash, two letters wide. A typeface whose letters are all one width has to squeeze it into one,
 * where it can't be told from a hyphen. So each typeface gets a font of its own with nothing in it but that
 * dash, as thick and as high as the typeface's hyphen, made here to its measure.
 */
const UNITS = 1000

/** A TrueType font whose only letter is an em dash, `wide` across, from `low` to `high` above the line, with `gap` left clear at each end. */
export function dashFont({ wide, gap, low, high }: { wide: number; gap: number; low: number; high: number }): ArrayBuffer {
	const u16 = (...all: number[]) => all.flatMap((n) => [(n >> 8) & 255, n & 255])
	const u32 = (...all: number[]) => all.flatMap((n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])
	const [left, right] = [gap, wide - gap]
	const box = u16(left, low, right, high)
	// One outline, a rectangle, its corners as steps from one to the next.
	const glyph = [...u16(1), ...box, ...u16(3, 0), 1, 1, 1, 1, ...u16(left, 0, right - left, 0), ...u16(low, high - low, 0, low - high)]
	const name = [...'EmDash'].flatMap((c) => u16(c.charCodeAt(0)))
	const NAMES = [1, 2, 4, 6]
	const tables: Record<string, number[]> = {
		'OS/2': [...u16(4, wide, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), ...Array<number>(10).fill(0), ...u32(2, 0, 0, 0), ...[...'NONE'].map((c) => c.charCodeAt(0)), ...u16(64, 0x2014, 0x2014, 800, -200, 0, 800, 200), ...u32(1, 0), ...u16(500, 700, 0, 32, 1)],
		cmap: [...u16(0, 1, 3, 1), ...u32(12), ...u16(4, 32, 0, 4, 4, 1, 0, 0x2014, 0xffff, 0, 0x2014, 0xffff, 1 - 0x2014, 1, 0, 0)],
		glyf: glyph,
		head: [...u32(0x10000, 0x10000, 0, 0x5f0f3cf5), ...u16(3, UNITS), ...u32(0, 0, 0, 0), ...box, ...u16(0, 8, 2, 1, 0)],
		hhea: [...u32(0x10000), ...u16(800, -200, 0, wide, left, gap, right, 1, 0, 0, 0, 0, 0, 0, 0, 2)],
		hmtx: u16(wide, 0, wide, left),
		loca: u32(0, 0, glyph.length),
		maxp: [...u32(0x10000), ...u16(2, 4, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)],
		name: [...u16(0, NAMES.length, 6 + 12 * NAMES.length), ...NAMES.flatMap((id) => u16(3, 1, 0x409, id, name.length, 0)), ...name],
		post: u32(0x30000, 0, 0, 1, 0, 0, 0, 0),
	}
	const entries = Object.entries(tables)
	const sum = (bytes: number[]) => {
		let n = 0
		for (let i = 0; i < bytes.length; i += 4) n = (n + (((bytes[i] << 24) | ((bytes[i + 1] ?? 0) << 16) | ((bytes[i + 2] ?? 0) << 8) | (bytes[i + 3] ?? 0)) >>> 0)) >>> 0
		return n
	}
	const search = 2 ** Math.floor(Math.log2(entries.length))
	const out = [...u32(0x10000), ...u16(entries.length, search * 16, Math.log2(search), (entries.length - search) * 16)]
	const body: number[] = []
	for (const [tag, bytes] of entries) {
		out.push(...[...tag].map((c) => c.charCodeAt(0)), ...u32(sum(bytes), 12 + 16 * entries.length + body.length, bytes.length))
		body.push(...bytes, ...Array<number>((4 - (bytes.length % 4)) % 4).fill(0))
	}
	return new Uint8Array([...out, ...body]).buffer
}

const made = new Map<string, Promise<string>>()

/** The name of the font with a typeface's dash, once it can be used. `stack` is the typeface as CSS has it, already loaded. */
export function dashFor(family: string, stack: string): Promise<string> {
	let name = made.get(family)
	if (!name) {
		name = (async () => {
			const ctx = document.createElement('canvas').getContext('2d')!
			ctx.font = `${UNITS}px ${stack}`
			const hyphen = ctx.measureText('-')
			const wide = Math.round(ctx.measureText('0').width * 2)
			const font = new FontFace(`Em Dash ${made.size}`, dashFont({ wide, gap: Math.round(wide / 20), low: Math.round(-hyphen.actualBoundingBoxDescent), high: Math.round(hyphen.actualBoundingBoxAscent) }), { unicodeRange: 'U+2014', weight: '100 900' })
			document.fonts.add(await font.load())
			return font.family.replace(/^"|"$/g, '')
		})()
		made.set(family, name)
	}
	return name
}
