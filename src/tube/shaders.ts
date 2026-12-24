/**
 * The tube's passes. The painted screen goes into the phosphor (which fades slowly), the phosphor's light
 * is blurred twice (a tight halo and a wide glow), and the last pass draws the glass and the case.
 */
const HEAD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
`

export const VERTEX = `#version 300 es
out vec2 uv;
void main() {
	uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
	gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`

/** New light replaces old at once; old light fades away. */
export const PHOSPHOR = `${HEAD}
uniform sampler2D uBeam, uLast;
uniform float uKeep;
void main() {
	vec3 beam = texture(uBeam, uv).rgb;
	vec3 last = texture(uLast, uv).rgb * uKeep - 0.003;
	o = vec4(max(beam, last), 1.0);
}`

export const BLUR = `${HEAD}
uniform sampler2D uFrom;
uniform vec2 uStep;
void main() {
	vec3 sum = texture(uFrom, uv).rgb * 0.1964826;
	sum += (texture(uFrom, uv + uStep * 1.4117647).rgb + texture(uFrom, uv - uStep * 1.4117647).rgb) * 0.2969069;
	sum += (texture(uFrom, uv + uStep * 3.2941176).rgb + texture(uFrom, uv - uStep * 3.2941176).rgb) * 0.0944704;
	sum += (texture(uFrom, uv + uStep * 5.1764706).rgb + texture(uFrom, uv - uStep * 5.1764706).rgb) * 0.0103814;
	o = vec4(sum, 1.0);
}`

export const TUBE = `${HEAD}
uniform sampler2D uLight, uHalo, uGlow;
uniform vec2 uRes;       // the canvas, in device pixels
uniform float uDpr;
uniform vec4 uGlass;     // the glass's box in CSS pixels, y down
uniform vec2 uPicture;   // the picture's size in CSS pixels
uniform vec2 uBow;       // side, swell (geometry.ts)
uniform vec3 uPhosphor;  // the coating's colour
uniform float uColor;    // 1 for a colour tube
uniform float uTime, uMotion;
uniform float uBright, uBloom, uRoom, uLines;
uniform vec4 uFaults;    // snow, jitter, flicker, roll
uniform float uLit;      // how far black is from black
uniform float uScene;    // what the glass reflects, by its place in SCENES (knobs.ts)
uniform vec3 uRaster;    // how open the picture is across and down, and its flash, while warming up

const float RADIUS = 30.0;
const float LIP = 5.0;    // unlit glass around the picture
const float BEZEL = 24.0; // the slope from the case down to the glass

float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float value(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec2 bulge(vec2 p) {
	float r = (1.0 + uBow.y * dot(p, p)) / (1.0 + uBow.y);
	return p * (1.0 + uBow.x * p.yx * p.yx) * r;
}
float box(vec2 p, vec2 b, float r) {
	vec2 d = abs(p) - b + r;
	return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
float edge(vec2 q) { return box(q * uGlass.zw * 0.5, uGlass.zw * 0.5, RADIUS); }
vec2 at(vec2 px) { return bulge((px - uGlass.xy) / uGlass.zw * 2.0 - 1.0); }
// The picture's canvas is stored top row first.
vec2 tex(vec2 q) { return q * 0.5 + 0.5; }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 screen(vec3 a, vec3 b) { return 1.0 - (1.0 - clamp(a, 0.0, 1.0)) * (1.0 - clamp(b, 0.0, 1.0)); }
/** Light of a strength, in the coating's colour, whiter where the beam is hottest. */
vec3 lit(vec3 c) {
	float l = lum(c);
	vec3 mono = uPhosphor * l + (1.0 - uPhosphor) * (pow(l, 4.0) * 0.38 + l * uLit * 0.42);
	return mix(mono, c, uColor);
}

vec3 picture(vec2 q, vec2 px) {
	// A tube that is warming up draws a line, then opens.
	vec2 r = q / max(uRaster.xy, vec2(0.002));
	vec2 t = tex(r);
	float row = floor(t.y * uPicture.y * 0.5);
	float wobble = (hash(vec2(row, floor(uTime * 30.0))) - 0.5) * 0.35 + sin(t.y * 9.0 + uTime * 1.7) * 0.18;
	// A set that can't hold its lines pulls some of them aside now and then.
	float beat = floor(uTime * 7.0);
	float tear = step(0.90, hash(vec2(beat, 3.0))) * smoothstep(0.07, 0.0, abs(t.y - hash(vec2(beat, 9.0)))) * max(0.0, uFaults.y - 0.45) * 26.0;
	t.x += (wobble * uFaults.y * 4.0 + tear) * uMotion / uPicture.x;
	// Once it has closed there is no picture, not even a dot.
	float inside = step(abs(r.x), 1.0) * step(abs(r.y), 1.0) * step(0.001, min(uRaster.x, uRaster.y));

	// The three guns of a colour tube never quite meet near the edges.
	vec2 miss = vec2(0.35 + dot(q, q) * 0.5, 0.0) * q.x * uColor / uPicture;
	vec3 c = texture(uLight, t).rgb;
	if (uColor > 0.5) {
		c.r = texture(uLight, t - miss).r;
		c.b = texture(uLight, t + miss).b;
	}
	c *= inside;

	// Scan lines: the beam is fatter where it is brighter, so bright strokes close up.
	float pitch = 3.0;
	float y = t.y * uPicture.y / pitch;
	float away = abs(fract(y) - 0.5) * 2.0;
	float deep = uLines * smoothstep(1.6, 3.2, pitch * uDpr);
	float l = lum(c);
	float beam = 1.0 - deep * smoothstep(0.15, 1.0, away) * mix(0.72, 0.42, l);
	c *= beam * (1.0 + deep * 0.22);

	// A colour tube's stripes, one device pixel each.
	float stripe = mod(floor(px.x * uDpr), 3.0);
	vec3 mask = vec3(stripe == 0.0, stripe == 1.0, stripe == 2.0);
	c *= mix(vec3(1.0), 0.8 + mask * 0.5, uColor * uLines);
	// Grain in the coating.
	c *= 0.94 + 0.12 * hash(floor(px * uDpr) + 7.0);

	vec3 halo = texture(uHalo, t).rgb * inside;
	vec3 glow = texture(uGlow, t).rgb * inside;
	vec3 light = lit(c * uBright);
	light = screen(light, lit(halo) * 0.46 * uBloom * uBright);
	light = screen(light, lit(glow) * 0.66 * uBloom * uBright);

	// The raster itself: black is never quite black, with a slow band and a little snow.
	float band = smoothstep(0.0, 1.0, 1.0 - abs(fract(t.y - uTime * 0.07) - 0.5) * 5.0);
	float seed = fract(uTime * uMotion) * 311.0;
	float grain = hash(floor(px * uDpr * 0.75) + seed);
	float snow = (grain - 0.5) * 0.22 + (value(px * 0.45 + seed * 7.0) - 0.5) * 0.16 * uFaults.x;
	snow += step(1.0 - 0.004 * uFaults.x, grain) * 0.55 * max(0.0, uFaults.x - 0.3);
	vec3 coat = mix(uPhosphor, vec3(0.8, 0.88, 1.0), uColor);
	float black = 0.02 + 0.1 * uLit + 0.66 * pow(uLit, 2.4);
	light = screen(light, coat * inside * uBright * black * beam * (1.0 - 0.25 * dot(q, q) * 0.5));
	light += coat * inside * uBright * (0.08 * uFaults.w * band * uMotion + snow * uFaults.x);
	light *= 1.0 + 0.22 * max(0.0, uFaults.w - 0.15) * (band - 0.4) * uMotion;
	light += coat * inside * uRaster.z;
	light *= 1.0 + 0.06 * uFaults.z * uMotion * sin(uTime * 47.0) * sin(uTime * 3.1);
	return light * (1.0 - 0.17 * dot(q, q) * 0.7);
}

/** What the room puts in the glass. It lies on a rounder surface than the picture, so it bends more. */
vec3 reflection(vec2 q) {
	vec2 p = q + vec2(0.11, 0.07) * q.yx * q.yx * sign(q);
	if (uScene < 0.5) return vec3(0.0);
	if (uScene < 1.5) { // a window, up to the left
		vec2 w = q + vec2(0.56, 0.60) + vec2(0.11, 0.07) * q.yx * q.yx;
		w.x += w.y * 0.22;
		float pane = smoothstep(0.03, -0.03, box(w, vec2(0.20, 0.20), 0.035));
		float bars = smoothstep(0.004, 0.012, abs(w.x)) * smoothstep(0.006, 0.018, abs(w.y));
		return vec3(0.80, 0.90, 1.0) * pane * (0.35 + 0.65 * bars) * (0.085 - 0.14 * w.y);
	}
	if (uScene < 2.5) { // low sun through blinds
		vec2 w = p - vec2(0.46, -0.42);
		w.x -= w.y * 0.30;
		w.y += w.x * 0.10;
		float pane = smoothstep(0.05, -0.05, box(w, vec2(0.34, 0.36), 0.02));
		float slat = smoothstep(0.18, 0.34, abs(fract(w.y * 13.0) - 0.5));
		float cord = smoothstep(0.003, 0.010, abs(abs(w.x) - 0.17));
		return vec3(1.0, 0.80, 0.52) * pane * slat * (0.4 + 0.6 * cord) * (0.105 - 0.10 * w.y);
	}
	if (uScene < 3.5) { // an office ceiling: rows of tubes, going away
		vec3 c = vec3(0.0);
		for (int i = 0; i < 3; i++) {
			float far = float(i);
			float y = p.y + 0.86 - far * 0.17;
			float wide = 0.20 - far * 0.045;
			float x = abs(p.x + 0.05) - (0.42 - far * 0.10);
			x -= y * 0.5 * sign(p.x);
			float fixture = smoothstep(0.018, -0.018, box(vec2(x, y), vec2(wide, 0.052 - far * 0.012), 0.01));
			float tubes = 0.45 + 0.55 * smoothstep(0.25, 0.5, abs(fract(y / (0.052 - far * 0.012) * 0.75) - 0.5));
			c += vec3(0.88, 1.0, 0.96) * fixture * tubes * (0.17 - far * 0.045);
		}
		return c;
	}
	if (uScene < 4.5) { // a desk lamp, up to the right
		vec2 w = p - vec2(0.58, -0.52);
		float shade = smoothstep(0.02, -0.02, max(abs(w.y) - 0.13, abs(w.x) - 0.13 - w.y * 0.55));
		float bulb = exp(-dot(w - vec2(0.0, 0.10), w - vec2(0.0, 0.10)) * 60.0);
		float cone = smoothstep(0.0, 0.5, w.y - 0.10) * smoothstep(0.10, -0.12, abs(w.x) - 0.12 - w.y * 0.75) * exp(-(w.y - 0.13) * 3.2);
		float stem = smoothstep(0.012, 0.0, abs(w.x)) * step(0.13, w.y) * smoothstep(0.62, 0.4, w.y);
		return vec3(1.0, 0.72, 0.38) * (shade * (0.06 + 0.26 * bulb) + exp(-dot(w, w) * 5.0) * 0.045 + cone * 0.03 + stem * 0.05);
	}
	// a city at night: towers with a few windows lit, and two signs
	vec2 w = p * vec2(1.0, 1.0) + vec2(0.0, 0.10);
	vec3 c = vec3(0.10, 0.07, 0.17) * smoothstep(-0.95, 0.0, w.y) * smoothstep(0.12, -0.05, w.y) * 0.55;
	float lot = floor(w.x * 9.0);
	float top = -0.18 - 0.50 * hash(vec2(lot, 5.0));
	float tower = step(top, w.y) * smoothstep(0.06, -0.02, w.y);
	c *= 1.0 - 0.85 * tower;
	vec2 cell = vec2(w.x * 45.0, w.y * 30.0);
	vec2 in_ = abs(fract(cell) - 0.5);
	float on = step(0.80 + 0.14 * hash(vec2(lot, 11.0)), hash(floor(cell) + 2.0)) * smoothstep(0.40, 0.22, max(in_.x, in_.y)) * step(0.1, fract(w.x * 9.0));
	c += mix(vec3(1.0, 0.72, 0.36), vec3(0.62, 0.82, 1.0), step(0.6, hash(floor(cell) + 8.0))) * on * tower * 0.12;
	float pink = box(w - vec2(-0.42, -0.36), vec2(0.028, 0.15), 0.02);
	float cyan = box(w - vec2(0.50, -0.27), vec2(0.12, 0.030), 0.02);
	c += vec3(1.0, 0.16, 0.50) * (smoothstep(0.012, -0.004, abs(pink)) * 0.24 + exp(-max(pink, 0.0) * 13.0) * 0.055);
	c += vec3(0.12, 0.85, 1.0) * (smoothstep(0.012, -0.004, abs(cyan)) * 0.22 + exp(-max(cyan, 0.0) * 13.0) * 0.050);
	return c * 1.5;
}
/** The colour of the room's light on the case. */
vec3 air() {
	if (uScene > 4.5) return vec3(0.78, 0.74, 1.02);
	if (uScene > 3.5) return vec3(1.07, 0.95, 0.76);
	if (uScene > 2.5) return vec3(0.97, 1.03, 1.0);
	if (uScene > 1.5) return vec3(1.05, 0.97, 0.86);
	return vec3(1.0);
}

vec3 glass(vec2 q, float d, vec2 px) {
	vec3 c = picture(q, px);
	// The coating is a grey-green powder when nothing lights it.
	c += vec3(0.052, 0.062, 0.058) * uRoom * (1.0 - 0.45 * dot(q, q) * 0.5);

	// The room in the glass, and a sheen along the top.
	c += reflection(q) * uRoom;
	c += vec3(0.9, 0.95, 1.0) * air() * smoothstep(-0.55, -1.05, q.y + q.x * q.x * 0.14) * 0.075 * uRoom;
	// The thick edge catches light, and the bezel shades the glass just inside it.
	c *= smoothstep(LIP, -16.0, d) * 0.5 + 0.5;
	c += vec3(0.75, 0.85, 0.9) * exp(-abs(d - 1.0) * 0.45) * 0.07 * uRoom * (0.6 - 0.5 * q.y);
	return c;
}

vec3 shell(vec2 px, vec2 q, float d) {
	vec2 e = vec2(1.0, 0.0);
	vec2 n = normalize(vec2(edge(at(px + e.xy)) - edge(at(px - e.xy)), edge(at(px + e.yx)) - edge(at(px - e.yx))) + 1e-5);
	vec2 page = px / (uRes / uDpr);
	// Moulded plastic: fine pits, cloudy ageing.
	float pits = value(px * 1.15) * 0.55 + value(px * 2.3 + 19.0) * 0.45;
	vec3 plastic = vec3(0.800, 0.745, 0.640) * air() * (0.93 + 0.13 * pits) * (0.97 + 0.06 * value(px * 0.011));
	float room = 0.14 + 0.98 * uRoom;

	float slope = d - LIP;
	float face = smoothstep(BEZEL - 1.2, BEZEL + 1.2, slope);
	// The slope around the glass faces inward: its top is in shade, its bottom lit from above.
	float tilt = clamp(0.40 + 0.34 * n.y + 0.10 * n.x, 0.05, 1.0);
	vec3 well = plastic * 0.42 * tilt * room * mix(0.55, 1.0, clamp(slope / BEZEL, 0.0, 1.0));
	// The picture shines on the slope, mirrored about the edge of the glass.
	vec2 back = at(px - n * (d * 2.0 + 10.0));
	vec3 spill = lit(texture(uHalo, tex(back)).rgb) * 0.55 + lit(texture(uGlow, tex(at(px - n * (d + 34.0)))).rgb) * 1.5;
	spill *= uBright * uRaster.x * uRaster.y;
	well += spill * exp(-slope * 0.075) * 0.55;
	well *= 0.94 + 0.10 * pits;

	vec3 front = plastic * room * (1.08 - 0.26 * page.y) * (1.0 - 0.12 * pow(abs(page.x * 2.0 - 1.0), 3.0));
	front += spill * exp(-(slope - BEZEL) * 0.045) * 0.10;
	// A worn, rounded lip where the face turns down into the slope.
	float lip = exp(-pow((slope - BEZEL) / 1.5, 2.0));
	front += plastic * lip * room * (0.30 + 0.34 * n.y);
	// The case's own rounded edge, at the window's.
	vec2 size = uRes / uDpr;
	float rim = box(px - size * 0.5, size * 0.5, 14.0);
	front *= smoothstep(1.0, -9.0, rim) * 0.35 + 0.65;
	front += plastic * room * 0.16 * exp(-pow((px.y - 2.0) / 1.6, 2.0));
	front *= smoothstep(0.7, -0.7, rim);
	return mix(well, front, face);
}

void main() {
	vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
	vec2 q = at(px);
	float d = edge(q);
	vec3 c;
	float cover = smoothstep(LIP + 0.6, LIP - 0.6, d);
	if (cover >= 1.0) c = glass(q, d, px);
	else if (cover <= 0.0) c = shell(px, q, d);
	else c = mix(shell(px, q, d), glass(q, d, px), cover);
	c += (hash(gl_FragCoord.xy + 3.0) - 0.5) / 160.0;
	o = vec4(c, 1.0);
}`
