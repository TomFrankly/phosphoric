/**
 * The look's Icons pattern (look.css, data-parasol-effect…="icons"): a tile of small icons scattered and
 * turned a little, which look.css repeats and dissolves through the dither's own pixel pattern, in
 * the dither's away ink. Picked from design/gradient-gallery/icon-pattern.html:
 * {"set":"trio","style":"outline","arrange":"scatter","fade":"dissolve","place":"bottom","colour":"away","strength":"quiet","density":"medium","size":"medium"}.
 *
 * `iconTile` makes the tile as an SVG; look-icons.test.ts writes the default one into
 * styles/look-icons.css (UPDATE_LOOK_ICONS=1). An app can set its own tile on
 * `--parasol-look-icons-tile` (a url() of an image whose alpha is the pattern) with
 * `--parasol-look-icons-size`, from iconTile or by hand.
 */

/** Tabler icons (MIT), outline: ghost, bat, scary pumpkin. Only their alpha counts (a mask). */
export const LOOK_ICONS: Record<string, string> = {
	ghost: '<path d="M5 11a7 7 0 0 1 14 0v7a1.78 1.78 0 0 1-3.1 1.4a1.65 1.65 0 0 0-2.6 0a1.65 1.65 0 0 1-2.6 0a1.65 1.65 0 0 0-2.6 0A1.78 1.78 0 0 1 5 18zm5-1h.01M14 10h.01"/><path d="M10 14a3.5 3.5 0 0 0 4 0"/>',
	bat: '<path d="M17 16c.74-2.286 2.778-3.762 5-3c-.173-2.595.13-5.314-2-7.5c-1.708 2.648-3.358 2.557-5 2.5V4l-3 2l-3-2v4c-1.642.057-3.292.148-5-2.5c-2.13 2.186-1.827 4.905-2 7.5c2.222-.762 4.26.714 5 3c2.593 0 3.889.952 5 4c1.111-3.048 2.407-4 5-4"/><path d="M9 8a3 3 0 0 0 6 0"/>',
	'pumpkin-scary':
		'<path d="m9 15l1.5 1l1.5-1l1.5 1l1.5-1m-5-4h.01M14 11h.01"/><path d="M17 6.082c2.609.588 3.627 4.162 2.723 7.983s-2.75 6.44-5.359 5.853a3.4 3.4 0 0 1-.774-.279A3.7 3.7 0 0 1 12 20c-.556 0-1.09-.127-1.59-.362a3.3 3.3 0 0 1-.774.28c-2.609.588-4.456-2.033-5.36-5.853S4.391 6.67 7 6.082c1.085-.244 1.575.066 2.585.787C10.301 6.315 11.125 6 12 6c.876 0 1.699.315 2.415.87c1.01-.722 1.5-1.032 2.585-.788"/><path d="M12 6c0-1.226.693-2.346 1.789-2.894L14 3"/>',
}

export type IconTileOptions = {
	/** Icon bodies (24 × 24 outline paths, as Tabler's), picked from at random. */
	icons?: string[]
	/** Each icon's size, px. */
	size?: number
	/** Space from one icon's centre to the next, in icon sizes. */
	density?: number
	/** Icons across and down the tile; it repeats seamlessly. */
	cols?: number
	rows?: number
}

const hash = (x: number, y: number) => {
	const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
	return s - Math.floor(s)
}
const round = (n: number) => Math.round(n * 100) / 100

/** A seamless tile of scattered icons, as an SVG, and its size in px. */
export function iconTile({ icons = Object.values(LOOK_ICONS), size = 18, density = 1.65, cols = 6, rows = 9 }: IconTileOptions = {}) {
	const gap = Math.round(size * density)
	const w = cols * gap
	const h = rows * gap
	const scale = size / 24
	const uses: string[] = []
	for (let r = 0; r < rows; r++)
		for (let c = 0; c < cols; c++) {
			const h1 = hash(c, r), h2 = hash(c + 17, r - 3), h3 = hash(c - 9, r + 41)
			const x = c * gap + gap / 2 + (h1 - 0.5) * gap * 0.7
			const y = r * gap + gap / 2 + (h2 - 0.5) * gap * 0.7
			const deg = (h3 - 0.5) * 0.6 * (180 / Math.PI)
			const id = Math.floor(h3 * icons.length)
			// An icon over an edge is drawn again on the far side, so the tile repeats without a seam.
			const reach = size * 0.75
			for (const dx of [0, x < reach ? w : x > w - reach ? -w : null])
				for (const dy of [0, y < reach ? h : y > h - reach ? -h : null]) {
					if (dx === null || dy === null) continue
					uses.push(`<use href="#i${id}" transform="translate(${round(x + dx)} ${round(y + dy)}) rotate(${round(deg)}) scale(${round(scale)}) translate(-12 -12)"/>`)
				}
		}
	const defs = icons.map((body, i) => `<g id="i${i}">${body}</g>`).join('')
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs>${defs}</defs><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${uses.join('')}</g></svg>`
	return { svg, width: w, height: h }
}

/** An SVG as a CSS url(), escaped the way look.css's dither is. */
export const svgUrl = (svg: string) =>
	`url("data:image/svg+xml,${svg.replace(/[%#<>"'{}]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))}")`
