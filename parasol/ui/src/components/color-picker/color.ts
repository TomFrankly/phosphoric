// The ColorPicker's color math: hex text and HSV (hue 0–360, saturation and brightness 0–1).
// palette-data: the colors here are values being converted, not UI colors

/** Hue in degrees (0–360), saturation and value (brightness) from 0 to 1. */
export type Hsv = { h: number; s: number; v: number }

/** "#abc", "abc", "#AABBCC" or "aabbcc" as "#aabbcc"; null when it isn't a hex color. */
export function parseHex(input: string): string | null {
	const m = input.trim().replace(/^#/, '').toLowerCase()
	if (/^[0-9a-f]{3}$/.test(m)) return `#${[...m].map((c) => c + c).join('')}`
	if (/^[0-9a-f]{6}$/.test(m)) return `#${m}`
	return null
}

/** A hex color as HSV; text that isn't one reads as black. Grays have hue 0. */
export function hexToHsv(hex: string): Hsv {
	const h6 = parseHex(hex) ?? '#000000'
	const n = parseInt(h6.slice(1), 16)
	const r = ((n >> 16) & 255) / 255
	const g = ((n >> 8) & 255) / 255
	const b = (n & 255) / 255
	const max = Math.max(r, g, b)
	const d = max - Math.min(r, g, b)
	let h = 0
	if (d) {
		if (max === r) h = ((g - b) / d) % 6
		else if (max === g) h = (b - r) / d + 2
		else h = (r - g) / d + 4
		h = (h * 60 + 360) % 360
	}
	return { h, s: max ? d / max : 0, v: max }
}

/** HSV as a lowercase six-digit hex color ("#33aaff"). */
export function hsvToHex({ h, s, v }: Hsv): string {
	const f = (n: number) => {
		const k = (n + h / 60) % 6
		return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
	}
	return `#${[f(5), f(3), f(1)].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('')}`
}
