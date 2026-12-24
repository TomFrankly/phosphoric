// palette-data: the starter gradients' colours (pictures, not UI)

/**
 * Gradients: plain data, drawn pixel by pixel with colors mixed in OKLab, so blends keep their
 * brightness even. Linear, radial and conic read a color along the stops; freeform blends colored
 * points; liquid reads warped noise through the stops.
 *
 * Angles follow CSS: 0° points up, 90° to the right. Positions are 0 to 1 across the box.
 *
 * Each stop and point can be see-through (`a`, 0 to 1, opaque when missing), for fades. Colors mix
 * premultiplied, so fading to clear keeps the stop's own color instead of greying.
 */

export type GradientType =
	"linear" | "radial" | "conic" | "freeform" | "liquid";
export type GradientStop = { c: string; p: number; a?: number };
export type GradientPoint = { c: string; x: number; y: number; a?: number };

/** A stop's or point's opacity, 0 to 1. */
export const alphaOf = (s: { a?: number }) =>
	s.a == null ? 1 : Math.min(1, Math.max(0, s.a));
/** Whether any stop or point is see-through. */
export const hasAlpha = (g: Gradient) =>
	(g.type === "freeform" ? g.points : g.stops).some((s) => alphaOf(s) < 1);

export type Gradient = {
	type: GradientType;
	stops: GradientStop[];
	/** Freeform's colored points. */
	points: GradientPoint[];
	ang: number;
	/** Radial and conic center, and radial size. */
	cx: number;
	cy: number;
	r: number;
	/** `smooth` eases between stops. */
	ease: "linear" | "smooth";
	/** Freeform: how far each point's color reaches, 20 to 100. */
	soft: number;
	/** Liquid: how far the noise folds, its scale and which noise. */
	warp: number;
	zoom: number;
	seed: number;
	/** Hard steps instead of a smooth blend, 0 for none. */
	bands: number;
};

export const GRADIENT_TYPES: {
	id: GradientType;
	label: string;
	tip: string;
}[] = [
	{ id: "linear", label: "Linear", tip: "Linear" },
	{ id: "radial", label: "Radial", tip: "Radial" },
	{ id: "conic", label: "Conic", tip: "Conic: around a center" },
	{ id: "freeform", label: "Mesh", tip: "Mesh: colors as points you move" },
	{
		id: "liquid",
		label: "Liquid",
		tip: "Liquid: warped noise read through the colors",
	},
];

/** Where freeform points start: corners pulled in a little, then the middle. */
const FREE_POS = [
	[0.12, 0.15],
	[0.9, 0.12],
	[0.85, 0.9],
	[0.15, 0.85],
	[0.5, 0.5],
	[0.5, 0.15],
];

/** A gradient of `type` through `colors`. */
export function gradientOf(
	colors: string[],
	type: GradientType = "linear",
	more: Partial<Gradient> = {},
): Gradient {
	const c = colors.length ? colors : ["#000000", "#ffffff"];
	const list = c.length === 1 ? [c[0], c[0]] : c;
	const stops = (type === "conic" ? [...list, list[0]] : list).map(
		(col, i, all) => ({ c: col, p: i / (all.length - 1) }),
	);
	const points = list
		.slice(0, FREE_POS.length)
		.map((col, i) => ({ c: col, x: FREE_POS[i][0], y: FREE_POS[i][1] }));
	return {
		type,
		stops,
		points,
		ang: 135,
		cx: 0.5,
		cy: 0.5,
		r: 0.8,
		ease: "smooth",
		soft: 60,
		warp: 60,
		zoom: 100,
		seed: 0,
		bands: 0,
		...more,
	};
}

/** Gradients to start from. */
export const GRADIENT_STARTERS: { id: string; name: string; g: Gradient }[] = [
	{
		id: "sunset",
		name: "Sunset",
		g: gradientOf(["#2b1650", "#d9502f", "#ff9f43", "#b3226f"]),
	},
	{
		id: "ocean",
		name: "Ocean",
		g: gradientOf(["#031d3a", "#0b5d8f", "#1fb8c9", "#1d3fae"], "radial", {
			cx: 0.3,
			cy: 0.25,
			r: 1.1,
		}),
	},
	{
		id: "dusk",
		name: "Dusk",
		g: gradientOf(["#1b1838", "#48203f", "#b0505a", "#2c3c70"], "freeform"),
	},
	{
		id: "candy",
		name: "Candy",
		g: gradientOf(["#ff8fb1", "#ffd6a5", "#9bf6ff", "#bdb2ff"], "freeform"),
	},
	{
		id: "mint",
		name: "Mint",
		g: gradientOf(["#d8f3e4", "#7fd1b9", "#2a7f8f", "#f4f1de"], "linear", {
			ang: 160,
		}),
	},
	{
		id: "studio",
		name: "Studio",
		g: gradientOf(["#f2f2f0", "#cfd3d6", "#9aa3ab"], "radial", {
			cx: 0.5,
			cy: 0.35,
			r: 1.2,
		}),
	},
	{
		id: "mono",
		name: "Mono",
		g: gradientOf(["#0f1012", "#3a404a", "#8a93a0", "#16181d"], "conic", {
			ang: 200,
		}),
	},
	{
		id: "liquid",
		name: "Liquid",
		g: gradientOf(
			["#05051f", "#2962ff", "#3fbcff", "#ffb8c4", "#ffc24f"],
			"liquid",
			{ warp: 70, zoom: 90, seed: 4 },
		),
	},
];

/** Fills in fields a saved gradient lacks. Copied through JSON, since `g` may be a state proxy, which structuredClone refuses. */
export const withGradientDefaults = (
	g: Partial<Gradient> | undefined,
): Gradient => ({
	...GRADIENT_STARTERS[0].g,
	...(JSON.parse(JSON.stringify(g ?? {})) as Partial<Gradient>),
});

// Color math.
type Rgb = [number, number, number];
export function hexRgb(hex: string): Rgb {
	let h = hex.replace("#", "");
	if (h.length === 3) h = [...h].map((x) => x + x).join("");
	const n = parseInt(h.slice(0, 6), 16) || 0;
	return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const rgbHex = (r: number, g: number, b: number) =>
	"#" +
	[r, g, b]
		.map((v) =>
			Math.round(Math.min(1, Math.max(0, v || 0)) * 255)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("");
const toLin = (v: number) =>
	v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const toSrgb = (v: number) =>
	v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
export function oklab([r, g, b]: Rgb): Rgb {
	r = toLin(r);
	g = toLin(g);
	b = toLin(b);
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
}
export function fromOklab([L, a, b]: Rgb): Rgb {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
		toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
		toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
	].map((v) => Math.min(1, Math.max(0, v || 0))) as Rgb;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

// Value noise and fractal noise, for liquid.
const hash = (x: number, y: number) => {
	let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function vnoise(x: number, y: number) {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	const xf = x - xi;
	const yf = y - yi;
	const u = xf * xf * (3 - 2 * xf);
	const v = yf * yf * (3 - 2 * yf);
	const a = hash(xi, yi);
	const b = hash(xi + 1, yi);
	const c = hash(xi, yi + 1);
	const d = hash(xi + 1, yi + 1);
	return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number) =>
	(vnoise(x, y) * 0.5 +
		vnoise(x * 2.03 + 17.1, y * 2.03 + 3.7) * 0.25 +
		vnoise(x * 4.01 + 9.2, y * 4.01 + 31.3) * 0.125) /
	0.875;
/** Domain warping: noise moves the point before a second noise is read there, folding soft clouds into ribbons. */
function liquid(px: number, py: number, g: Gradient) {
	const s = (g.zoom / 100) * 1.8;
	const A = (g.warp / 100) * 3;
	const o = g.seed * 7.31;
	const x = px * s + o;
	const y = py * s - o;
	const qx = fbm(x, y);
	const qy = fbm(x + 5.2, y + 1.3);
	const u = fbm(x + A * qx, y + A * qy);
	return Math.min(1, Math.max(0, (u - 0.28) / 0.44));
}

type Rgba = [number, number, number, number];
/** A stop's OKLab color times its opacity, then the opacity. */
const premul = (c: string, a: number): Rgba => {
	const [L, A, B] = oklab(hexRgb(c));
	return [L * a, A * a, B * a, a];
};
/** Back from premultiplied OKLab to 0–1 RGB and opacity. */
function unpremul([L, A, B, a]: Rgba): Rgba {
	if (a <= 1e-6) return [0, 0, 0, 0];
	const [r, g, b] = fromOklab([L / a, A / a, B / a]);
	return [r, g, b, a];
}

/** 256 colors along the stops, as 0–1 RGBA. */
function lut(g: Gradient): Float32Array {
	const stops = [...g.stops]
		.sort((a, b) => a.p - b.p)
		.map((s) => ({ p: s.p, c: premul(s.c, alphaOf(s)) }));
	const out = new Float32Array(256 * 4);
	if (!stops.length) return out;
	for (let i = 0; i < 256; i++) {
		let t = i / 255;
		if (g.bands > 1) t = Math.min(1, Math.floor(t * g.bands) / (g.bands - 1));
		let c: Rgba;
		if (t <= stops[0].p) c = stops[0].c;
		else if (t >= stops[stops.length - 1].p) c = stops[stops.length - 1].c;
		else {
			let k = 0;
			while (t > stops[k + 1].p) k++;
			const a = stops[k];
			const b = stops[k + 1];
			let u = (t - a.p) / Math.max(1e-6, b.p - a.p);
			if (g.ease === "smooth") u = smooth(u);
			c = [
				lerp(a.c[0], b.c[0], u),
				lerp(a.c[1], b.c[1], u),
				lerp(a.c[2], b.c[2], u),
				lerp(a.c[3], b.c[3], u),
			];
		}
		out.set(unpremul(c), i * 4);
	}
	return out;
}

/** The color at `u` (0 to 1) along the stops. */
export function colorAt(g: Gradient, u: number): string {
	const L = lut({ ...g, bands: 0 });
	const i = Math.round(Math.max(0, Math.min(1, u)) * 255) * 4;
	return rgbHex(L[i], L[i + 1], L[i + 2]);
}

/** The opacity at `u` (0 to 1) along the stops. */
export function alphaAt(g: Gradient, u: number): number {
	const L = lut({ ...g, bands: 0 });
	return L[Math.round(Math.max(0, Math.min(1, u)) * 255) * 4 + 3];
}

/** Paints the gradient into RGBA pixels, `w` × `h`. */
export function paintGradient(
	g: Gradient,
	w: number,
	h: number,
): Uint8ClampedArray<ArrayBuffer> {
	const d = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
	const aspect = w / h;
	const L = g.type === "freeform" ? null : lut(g);
	const ang = (g.ang * Math.PI) / 180;
	const dx = Math.sin(ang);
	const dy = -Math.cos(ang);
	const span = Math.abs(dx) * aspect + Math.abs(dy);
	const rad = Math.max(0.01, g.r) * Math.hypot(aspect, 1) * 0.5;
	const pts =
		g.type === "freeform"
			? g.points.map((p) => ({
					x: (p.x - 0.5) * aspect,
					y: p.y - 0.5,
					c: premul(p.c, alphaOf(p)),
				}))
			: [];
	const sd = 0.12 + (g.soft / 100) * 0.5;
	const sig = 1 / (sd * sd);
	let seed = 1;
	for (let y = 0; y < h; y++) {
		const py = (y + 0.5) / h - 0.5;
		for (let x = 0; x < w; x++) {
			const px = ((x + 0.5) / w - 0.5) * aspect;
			let r: number, gg: number, b: number, al: number;
			if (!L) {
				let sw = 0,
					l = 0,
					A = 0,
					B = 0,
					AL = 0;
				for (const p of pts) {
					const wt =
						Math.exp(-((px - p.x) ** 2 + (py - p.y) ** 2) * sig) + 1e-6;
					sw += wt;
					l += p.c[0] * wt;
					A += p.c[1] * wt;
					B += p.c[2] * wt;
					AL += p.c[3] * wt;
				}
				[r, gg, b, al] = sw
					? unpremul([l / sw, A / sw, B / sw, AL / sw])
					: [0, 0, 0, 0];
			} else {
				let u: number;
				if (g.type === "linear") u = (px * dx + py * dy) / span + 0.5;
				else if (g.type === "liquid") u = liquid(px, py, g);
				else if (g.type === "radial")
					u = Math.hypot(px - (g.cx - 0.5) * aspect, py - (g.cy - 0.5)) / rad;
				else {
					let a =
						Math.atan2(px - (g.cx - 0.5) * aspect, -(py - (g.cy - 0.5))) - ang;
					a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
					u = a / (2 * Math.PI);
				}
				const i = Math.max(0, Math.min(255, Math.round(u * 255))) * 4;
				r = L[i];
				gg = L[i + 1];
				b = L[i + 2];
				al = L[i + 3];
			}
			// A trace of noise, so smooth blends don't show steps.
			seed = (seed * 1664525 + 1013904223) >>> 0;
			const n = (seed / 4294967296 - 0.5) / 255;
			const o = (y * w + x) * 4;
			d[o] = (r + n) * 255;
			d[o + 1] = (gg + n) * 255;
			d[o + 2] = (b + n) * 255;
			d[o + 3] = al * 255;
		}
	}
	return d;
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * A canvas of the gradient for a `w` × `h` box. Gradients are soft, so they render at most a
 * little over 1000 px (less for the costly kinds) and are stretched to size; hard bands get more.
 */
export function gradientCanvas(
	g: Gradient,
	w: number,
	h: number,
): HTMLCanvasElement {
	const max =
		g.bands > 1
			? 2048
			: g.type === "liquid" || g.type === "freeform"
				? 640
				: 1024;
	const k = Math.min(1, max / Math.max(w, h));
	const pw = Math.max(1, Math.round(w * k));
	const ph = Math.max(1, Math.round(h * k));
	const key = `${JSON.stringify(g)}:${pw}x${ph}`;
	let c = cache.get(key);
	if (!c) {
		c = document.createElement("canvas");
		c.width = pw;
		c.height = ph;
		c.getContext("2d")!.putImageData(
			new ImageData(paintGradient(g, pw, ph), pw, ph),
			0,
			0,
		);
		if (cache.size > 24) cache.delete(cache.keys().next().value!);
		cache.set(key, c);
	}
	return c;
}

/** `hex` with opacity `a` as an eight-digit hex, or as it is when opaque. */
const withAlpha = (hex: string, a: number) =>
	a >= 1
		? hex
		: hex.slice(0, 7) +
			Math.round(a * 255)
				.toString(16)
				.padStart(2, "0");

/** A CSS look-alike, for small swatches and the stop bar. */
export function gradientCss(g: Gradient, direction?: string): string {
	const stops = [...g.stops]
		.sort((a, b) => a.p - b.p)
		.map((s) => `${withAlpha(s.c, alphaOf(s))} ${Math.round(s.p * 100)}%`)
		.join(", ");
	if (direction) return `linear-gradient(${direction} in oklab, ${stops})`;
	if (g.type === "freeform") {
		const pts = g.points;
		return (
			pts
				.map(
					(p) =>
						`radial-gradient(circle at ${p.x * 100}% ${p.y * 100}%, ${withAlpha(p.c, alphaOf(p))} 0, transparent 65%)`,
				)
				.join(", ") +
			(pts.every((p) => alphaOf(p) >= 1) ? `, ${pts[0]?.c ?? "#000"}` : "")
		);
	}
	if (g.type === "liquid") {
		const s = [...g.stops].sort((a, b) => a.p - b.p);
		const at = (k: number) => s[Math.min(s.length - 1, k)]?.c ?? "#000";
		return `radial-gradient(ellipse at 25% 30%, ${at(2)} 0, transparent 55%), radial-gradient(ellipse at 75% 65%, ${at(3)} 0, transparent 50%), linear-gradient(${g.ang}deg in oklab, ${stops})`;
	}
	if (g.type === "radial")
		return `radial-gradient(circle at ${g.cx * 100}% ${g.cy * 100}% in oklab, ${stops})`;
	if (g.type === "conic")
		return `conic-gradient(from ${g.ang}deg at ${g.cx * 100}% ${g.cy * 100}% in oklab, ${stops})`;
	return `linear-gradient(${g.ang}deg in oklab, ${stops})`;
}

/** The gradient changed to another type, keeping its colors. */
export function withType(g: Gradient, type: GradientType): Gradient {
	if (type === g.type) return g;
	const from =
		g.type === "freeform" ? g.points : [...g.stops].sort((a, b) => a.p - b.p);
	const colors = from.map((p) => p.c);
	// A conic's last stop repeats its first, to close the circle.
	const list =
		g.type === "conic" &&
		colors.length > 2 &&
		colors[0] === colors[colors.length - 1]
			? colors.slice(0, -1)
			: colors;
	const next = gradientOf(list, type, {
		ang: g.ang,
		cx: g.cx,
		cy: g.cy,
		r: g.r,
		ease: g.ease,
		soft: g.soft,
		warp: g.warp,
		zoom: g.zoom,
		seed: g.seed,
		bands: g.bands,
	});
	// Freeform keeps its points where they were.
	if (type === "freeform" && g.points.length)
		next.points = g.points.map((p, i) => ({ ...p, c: list[i % list.length] }));
	// Opacities go with their colors.
	const alphas = from.map(alphaOf);
	if (alphas.some((a) => a < 1)) {
		const keep = <T extends { a?: number }>(s: T, i: number): T => {
			const a = alphas[i % list.length];
			return a < 1 ? { ...s, a } : s;
		};
		next.stops = next.stops.map(keep);
		next.points = next.points.map(keep);
	}
	return next;
}
