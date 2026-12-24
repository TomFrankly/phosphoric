/** The color wheel drawn along Paper's Color Range hue slider: every hue, at one saturation and lightness. */
export const HUE_WHEEL = `linear-gradient(to right, ${[0, 60, 120, 180, 240, 300, 360].map((h) => `hsl(${h} 70% 50%)`).join(', ')})`
