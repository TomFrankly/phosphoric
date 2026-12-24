/**
 * The bulge of the glass, the same here as in the shader (shaders.ts, `bulge`), so the pointer lands
 * on what is drawn under it. Points on the glass and in the picture both run from -1 to 1.
 */
export type Point = { x: number; y: number }

/** How far the picture's sides bow and its middle swells, for a knob from 0 to 1. */
export const bow = (curve: number) => ({ side: 0.045 * curve, swell: 0.05 * curve })

/** The point of the picture seen at a point of the glass. */
export function bulge(p: Point, curve: number): Point {
	const { side, swell } = bow(curve)
	const r = (1 + swell * (p.x * p.x + p.y * p.y)) / (1 + swell)
	return { x: p.x * (1 + side * p.y * p.y) * r, y: p.y * (1 + side * p.x * p.x) * r }
}

/** The picture's size in CSS pixels: a little over the glass's, so its middle is drawn at 1:1. */
export const pictureSize = (glass: { w: number; h: number }, curve: number) => {
	const { swell } = bow(curve)
	return { w: Math.round(glass.w * (1 + swell)), h: Math.round(glass.h * (1 + swell)) }
}
