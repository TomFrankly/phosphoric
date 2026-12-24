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

/** The shapes of the glass and the case, which two passes share. */
const SHAPES = `${HEAD}
uniform vec2 uRes;       // the canvas, in device pixels
uniform float uDpr;
uniform vec4 uGlass;     // the glass's box in CSS pixels, y down
uniform vec2 uBow;       // side, swell (geometry.ts)
uniform float uScene;    // what the room is, by its place in SCENES (knobs.ts)
uniform float uRoom;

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
/** The colour of the room's light on the case. */
vec3 air() {
	if (uScene > 3.5) return vec3(1.07, 0.95, 0.76);
	if (uScene > 2.5) return vec3(0.97, 1.03, 1.0);
	if (uScene > 1.5) return vec3(1.05, 0.97, 0.86);
	return vec3(1.0);
}`

/**
 * The case, lit by the room: one lamp up to the left, and light from all round. Everything on it has a height,
 * a slope and a shadow, so the controls and the plastic are lit alike. It is drawn again only when it changes.
 * Alpha is how well a place takes light from the screen.
 */
export const CASE = `${SHAPES}
uniform sampler2D uPrint; // dark ink in red, orange in green
uniform vec4 uChin, uBadge, uBank, uPower; // left, top, width, height
uniform vec4 uCaps[5], uKnobs[7];          // boxes; middle, radius, turn
uniform float uPressed, uOn;

const vec3 KEY = normalize(vec3(-0.38, -0.72, 0.62));
const vec2 CAST = vec2(0.53, 1.0); // which way shadows fall

float soft(float x, float k) { return x > 20.0 * k ? x : k * log(1.0 + exp(x / k)); }
float at4(vec4 b, vec2 px, float grow, float r) { return box(px - b.xy - b.zw * 0.5, b.zw * 0.5 + grow, r); }
vec4 rocker() { return vec4(uPower.xy, uPower.z - 20.0, uPower.w); }
vec2 lamp() { return vec2(uPower.x + uPower.z - 7.0, uPower.y + uPower.w * 0.5); }

/** How high the plastic stands, in pixels. */
float form(vec2 px) {
	float s = edge(at(px)) - LIP;
	// Down to the glass, over a rounded lip.
	float h = -0.95 * soft(BEZEL - s, 2.4);
	// The case turns away at its edges.
	vec2 size = uRes / uDpr;
	float t = clamp(1.0 + box(px - size * 0.5, size * 0.5, 14.0) / 12.0, 0.0, 1.0);
	h -= 9.0 * (1.0 - sqrt(max(1.0 - t * t, 0.0004)));
	if (uChin.w > 0.0) {
		// The controls are on a part of their own, a little lower, with a gap where the two meet.
		float y = px.y - uChin.y - 5.0;
		h -= 2.2 * exp(-y * y / 1.1) + 0.8 * smoothstep(-1.0, 1.5, y);
		h -= 3.0 * smoothstep(1.2, -1.4, at4(uBank, px, 2.0, 7.0));
		h -= 2.4 * smoothstep(1.2, -1.2, at4(rocker(), px, 2.5, 6.0));
		h -= 1.2 * smoothstep(1.2, -1.2, length(px - lamp()) - 7.0);
		for (int i = 0; i < 7; i++) if (uKnobs[i].z > 0.0) h -= 1.5 * smoothstep(2.2, -1.2, length(px - uKnobs[i].xy) - uKnobs[i].z - 3.5);
	}
	// The mould's own grain.
	return h + 0.055 * value(px * 1.5) + 0.050 * value(px * 2.9 + 19.0);
}

/** \`flat\` plastic facing out comes back about as it is. */
vec3 lit(vec3 base, vec3 n, float gloss, float sharp, float sun, float open) {
	float key = max(dot(n, KEY), 0.0) / KEY.z;
	vec3 sky = mix(vec3(0.50, 0.46, 0.41), vec3(1.02, 1.04, 1.07), 0.5 - 0.5 * n.y);
	vec3 h = normalize(KEY + vec3(0.0, 0.0, 1.0));
	return base * (key * sun * 0.60 + sky * open * 0.50) + gloss * pow(max(dot(n, h), 0.0), sharp) * sun;
}
/** The shadow of something \`tall\` whose edge is \`d\` away: 1 in the light. */
float shade(float d, float blur, float deep) { return 1.0 - deep * smoothstep(blur, -blur, d); }
float capsule(vec2 p, vec2 to) { return length(p - to * clamp(dot(p, to) / dot(to, to), 0.0, 1.0)); }
/** The normal of a pad with rounded shoulders, its edge \`d\` away and the way out along \`g\`. */
vec3 pad(float d, vec2 g, float round_) {
	float t = clamp(1.0 + d / round_, 0.0, 1.0);
	return normalize(vec3(g * t * t * 1.3, 1.0));
}
vec2 slopeOf(vec4 b, vec2 px, float r) {
	vec2 e = vec2(0.5, 0.0);
	return vec2(at4(b, px + e.xy, 0.0, r) - at4(b, px - e.xy, 0.0, r), at4(b, px + e.yx, 0.0, r) - at4(b, px - e.yx, 0.0, r));
}
vec2 inks(vec2 px) {
	vec2 at_ = (px - uChin.xy) / uChin.zw;
	return at_.x < 0.0 || at_.y < 0.0 || at_.x > 1.0 || at_.y > 1.0 ? vec2(0.0) : texture(uPrint, at_).rg;
}
/** The badge stands off the plastic by the thickness of its ink, with its edges rounded over. */
float relief(vec2 px) {
	float sum = 0.0;
	for (int i = 0; i < 8; i++) {
		float a = float(i) * 0.7853982;
		vec2 k = inks(px + vec2(cos(a), sin(a)) * 0.85);
		sum += min(1.0, k.r + k.g);
	}
	return sum / 8.0;
}

/** How much of the badge's paint years of sleeves and cleaning have left, most of it lost along its edges. */
float paint(vec2 px, float thick) {
	vec2 p = px - uBadge.xy;
	float chip = 0.52 * value(p * 0.31 + 5.0) + 0.31 * value(p * 0.83 + 31.0) + 0.17 * value(p * 2.3 + 11.0);
	// The lower corner toward the hand has had the most of it.
	float handled = 0.11 * smoothstep(0.35, 1.0, 0.45 * p.x / uBadge.z + 0.65 * p.y / uBadge.w);
	float left_ = smoothstep(-0.01, 0.06, 0.445 + 0.36 * thick - handled - chip);
	// Fine scratches, nearly along one line, each fading out where the pressure did.
	for (int i = 0; i < 3; i++) {
		float a = -0.42 + float(i) * 0.21;
		vec2 q = vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a));
		float off = abs(q.y - uBadge.w * (0.42 + 0.17 * float(i)) - 1.2 * value(vec2(q.x * 0.05, float(i) * 7.0)));
		left_ *= 1.0 - 0.75 * smoothstep(0.75, 0.15, off) * smoothstep(0.50, 0.66, value(vec2(q.x * 0.06 + float(i) * 13.0, 3.0)));
	}
	return left_;
}

/** A knob: a black ribbed skirt, and a cap of spun metal with a line cut in it. */
vec4 knob(vec2 p, float r, float turn) {
	float l = length(p);
	vec2 out_ = p / max(l, 0.001);
	float a = atan(p.x, -p.y) - turn;
	float top = r * 0.70;
	// The skirt slopes, and its ribs catch the light one by one.
	float rib = sin(a * 40.0);
	vec3 n = normalize(vec3(out_ * 1.05 + vec2(-out_.y, out_.x) * rib * 0.65, 0.72));
	vec3 c = lit(vec3(0.075, 0.070, 0.066) * (0.75 + 0.35 * rib), n, 0.16, 14.0, 1.0, smoothstep(0.0, r * 0.2, r - l) * 0.5 + 0.5);
	// A white mark down the skirt.
	vec2 way = vec2(sin(turn), -cos(turn));
	float across = abs(dot(p, vec2(-way.y, way.x))), along = dot(p, way);
	c = mix(c, lit(vec3(0.86, 0.83, 0.76), n, 0.0, 1.0, 1.0, 1.0), smoothstep(1.3, 0.7, across) * smoothstep(top, top + 1.0, along) * smoothstep(r - 0.6, r - 1.6, along));
	// Where the cap meets the skirt there is a dark line, then a bright chamfer.
	c *= 1.0 - 0.75 * exp(-pow((l - top - 0.7) / 0.9, 2.0));
	// Metal turned on a lathe shines in two fans, toward the light and away from it.
	float fan = dot(out_, normalize(KEY.xy));
	float ring = hash(vec2(floor(l * 3.0), 4.0)) * 0.10 + 0.95;
	vec3 metal = vec3(0.60, 0.585, 0.56) * ring * (0.38 + 0.75 * pow(abs(fan), 5.0) + 0.22 * pow(1.0 - abs(fan), 6.0) + 0.16 * -out_.y * l / top);
	metal *= 1.0 - 0.85 * smoothstep(1.1, 0.5, across) * smoothstep(top * 0.18, top * 0.26, along) * smoothstep(top - 1.6, top - 2.4, along);
	metal += vec3(0.35) * smoothstep(0.5, 0.0, abs(across - 1.2)) * step(top * 0.22, along) * step(along, top - 2.0) * 0.5;
	float chamfer = exp(-pow((l - top + 0.8) / 0.8, 2.0));
	metal = mix(metal, vec3(0.95, 0.93, 0.90) * (0.45 + 0.75 * max(0.0, fan)), chamfer * 0.75);
	c = mix(c, metal, smoothstep(top + 0.5, top - 0.5, l));
	return vec4(c, smoothstep(0.6, -0.6, l - r));
}

vec3 glowOf(int i, vec2 p) {
	if (i == 0) return vec3(1.0, 0.52, 0.06);
	if (i == 1) return vec3(0.12, 0.88, 0.28);
	if (i == 2) return vec3(0.14, 0.50, 1.0);
	if (i == 3) return vec3(0.88, 0.94, 1.0);
	return p.x < -2.0 ? vec3(0.95, 0.17, 0.12) : p.x < 2.0 ? vec3(0.14, 0.80, 0.25) : vec3(0.16, 0.38, 1.0);
}

void main() {
	vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
	float s = edge(at(px)) - LIP;
	if (s < -2.0) { o = vec4(0.0); return; }
	vec2 e = vec2(0.5, 0.0);
	vec3 n = normalize(vec3(form(px - e.xy) - form(px + e.xy), form(px - e.yx) - form(px + e.yx), 1.0));
	vec2 page = px / (uRes / uDpr);

	// ABS that has seen some sun: cloudy, a little yellower toward the top, with a few dark specks.
	vec3 plastic = vec3(0.835, 0.795, 0.705) * (0.95 + 0.09 * value(px * 0.013 + 3.0)) * (0.985 + 0.03 * value(px * 0.45));
	plastic *= mix(vec3(1.0, 0.985, 0.94), vec3(1.0), page.y);
	plastic *= 1.0 - 0.28 * step(0.9994, hash(floor(px * 1.5)));
	float takes = 1.0;
	float sun = 1.0;
	float open = 1.0;

	// Deep in the slope there is less of the room to see, and the top lip keeps the lamp off it.
	float down = clamp(1.0 - s / BEZEL, 0.0, 1.0);
	open *= mix(1.0, 0.40, down);
	plastic *= mix(1.0, 0.62, smoothstep(0.0, 0.35, down));
	// Dust and hands: darker where a cloth doesn't reach.
	plastic *= 1.0 - 0.16 * exp(-abs(s - BEZEL + 3.0) * 0.35);

	vec3 ink = vec3(0.0);
	float inked = 0.0, gloss = 0.035;
	if (uChin.w > 0.0) {
		float y = px.y - uChin.y - 5.0;
		open *= 1.0 - 0.62 * exp(-y * y / 1.6);
		plastic *= 1.0 - 0.14 * exp(-abs(y) * 0.45);

		// Shadows on the plastic: tight where a thing meets it, soft and long down to the right.
		float wells = min(at4(uBank, px, 2.0, 7.0), at4(rocker(), px, 2.5, 6.0));
		if (wells < 0.0) { plastic = vec3(0.060, 0.055, 0.050); gloss = 0.02; open *= 0.55; sun *= smoothstep(-1.0, 6.0, -max(at4(uBank, px - CAST * 3.0, 2.0, 7.0) * step(wells + 0.001, at4(rocker(), px, 2.5, 6.0)), -20.0)) ; }
		for (int i = 0; i < 7; i++) {
			vec4 k = uKnobs[i];
			if (k.z <= 0.0) continue;
			vec2 p = px - k.xy;
			sun *= shade(capsule(p, CAST * 11.0) - k.z + 2.0, 5.5, 0.72);
			open *= shade(length(p) - k.z - 1.0, 5.0, 0.55);
		}

		// The printing. Ink sinks into the grain, and has rubbed off a little; the badge's is thick enough to feel.
		vec2 k = inks(px);
		float rub = smoothstep(0.03, 0.13, value(px * 0.85 + 40.0) * value(px * 0.17 + 9.0) + 0.02);
		bool badge = at4(uBadge, px, 8.0, 2.0) < 0.0;
		inked = min(1.0, k.r + k.g) * mix(0.86, 1.0, rub);
		ink = mix(vec3(0.050, 0.046, 0.042), vec3(0.98, 0.50, 0.05), k.g / max(k.r + k.g, 0.001));
		if (badge) {
			vec2 bevel = vec2(relief(px - e.xy) - relief(px + e.xy), relief(px - e.yx) - relief(px + e.yx));
			float here = relief(px);
			float left_ = paint(px, here);
			// Where paint is gone the plastic shows, a little stained, and a chip's rim catches the light.
			vec2 rim = vec2(paint(px - e.xy, here) - paint(px + e.xy, here), paint(px - e.yx, here) - paint(px + e.yx, here));
			plastic *= 1.0 - 0.20 * inked;
			// The orange has gone chalky in patches, and thin where it has been rubbed.
			float rubbed = smoothstep(0.42, 0.78, value((px - uBadge.xy) * vec2(0.055, 0.11) + 2.0));
			ink = mix(ink, mix(ink, vec3(0.80, 0.52, 0.26), 0.62), rubbed * k.g);
			ink *= 0.93 + 0.14 * value(px * 1.3 + 60.0);
			inked *= left_;
			n = normalize(n + vec3((bevel * 1.5 + rim * 0.5) * min(1.0, k.r + k.g), 0.0));
			sun *= 1.0 - 0.45 * max(0.0, relief(px - CAST * 0.9) - here);
			gloss = mix(gloss, mix(0.17, 0.07, rubbed), inked);
		}
		plastic = mix(plastic, ink, inked);
	}
	vec3 c = lit(plastic, n, gloss, 22.0, sun, open);

	if (uChin.w > 0.0) {
		for (int i = 0; i < 5; i++) {
			vec4 b = uCaps[i];
			bool in_ = float(i) == uPressed;
			// A key that is down sits lower: it is a little smaller to the eye, and hardly throws a shadow.
			b += in_ ? vec4(0.6, 1.4, -1.2, -1.2) : vec4(0.0, -0.8, 0.0, -0.4);
			float d = at4(b, px, 0.0, 3.0);
			c *= shade(at4(b, px - CAST * (in_ ? 0.6 : 2.0), 0.0, 3.0), 2.0, 0.65);
			if (d < 1.0) {
				vec2 g = slopeOf(b, px, 3.0);
				vec2 p = (px - b.xy - b.zw * 0.5);
				vec3 m = pad(d, g, 3.6);
				// A finger's hollow across the top.
				m = normalize(m + vec3(-p.x * 0.010, -p.y * 0.030, 0.0) + vec3(n.xy * 0.5, 0.0) * 0.5);
				vec3 key = lit(vec3(0.80, 0.77, 0.69) * (0.96 + 0.06 * value(px * 1.6)), m, 0.10, 26.0, in_ ? 0.62 : 1.0, in_ ? 0.66 : 1.0);
				// A coloured window let into it, with a lamp behind.
				vec3 hue = glowOf(i, p);
				float w = box(p, vec2(6.5, 2.4), 1.0);
				bool shines = in_ && uOn > 0.5;
				key *= 1.0 - 0.55 * exp(-max(w, 0.0) * 1.6);
				vec3 pane = shines ? hue * (1.05 + 0.5 * exp(-dot(p, p) * 0.05)) : hue * 0.26 + 0.05;
				pane += 0.22 * smoothstep(1.0, 0.0, abs(p.y + 1.3)) * (shines ? 0.6 : 1.0);
				key = mix(key, pane, smoothstep(0.5, -0.5, w));
				if (shines) key += hue * exp(-max(w, 0.0) * 0.42) * 0.42 * step(0.0, w);
				c = mix(c, key, smoothstep(0.5, -0.5, d));
			}
		}
		for (int i = 0; i < 7; i++) {
			vec4 k = uKnobs[i];
			if (k.z <= 0.0 || length(px - k.xy) > k.z + 1.0) continue;
			vec4 it = knob(px - k.xy, k.z, k.w);
			c = mix(c, it.rgb, it.a);
			takes = mix(takes, 0.5, it.a);
		}
		// The switch: a black rocker that leans to the side it was pressed on.
		vec4 b = rocker();
		float d = at4(b, px, -0.5, 3.0);
		if (d < 1.0) {
			vec2 p = px - b.xy - b.zw * 0.5;
			float lean = uOn > 0.5 ? 1.0 : -1.0;
			float half_ = smoothstep(-1.2, 1.2, p.y);
			vec3 m = normalize(pad(d, slopeOf(b, px, 3.0), 3.0) + vec3(0.0, mix(0.34, -0.20, half_) * lean + (lean < 0.0 ? -0.14 : 0.0), 0.0));
			vec3 key = lit(vec3(0.085, 0.080, 0.075), m, 0.20, 12.0, 1.0, mix(1.0, 0.55, lean > 0.0 ? 1.0 - half_ : half_));
			key *= 1.0 - 0.5 * exp(-p.y * p.y * 0.7);
			float mark = min(max(abs(p.x) - 0.8, abs(p.y + b.w * 0.25) - 3.2), abs(length(p - vec2(0.0, b.w * 0.25)) - 3.0) - 0.7);
			key = mix(key, vec3(0.78, 0.75, 0.68), smoothstep(0.4, -0.4, mark) * 0.9);
			c = mix(c, key, smoothstep(0.5, -0.5, d));
		}
		// The lamp: a red dome in a black collar.
		vec2 p = px - lamp();
		float l = length(p);
		vec3 dome = normalize(vec3(p / 4.6, 0.75));
		vec3 bulb = uOn > 0.5 ? vec3(1.0, 0.16, 0.07) * (0.75 + 0.8 * exp(-l * l * 0.13)) : lit(vec3(0.24, 0.035, 0.025), dome, 0.0, 1.0, 1.0, 1.0);
		bulb += pow(max(dot(dome, normalize(KEY + vec3(0.0, 0.0, 0.6))), 0.0), 40.0) * 0.75;
		c = mix(c, lit(vec3(0.05), vec3(p / 9.0, 0.9), 0.12, 10.0, 1.0, 1.0), smoothstep(6.8, 6.2, l));
		c = mix(c, bulb, smoothstep(4.9, 4.3, l));
		if (uOn > 0.5) c += vec3(1.0, 0.17, 0.07) * exp(-l * 0.22) * 0.22 * smoothstep(4.3, 5.0, l);
	}

	c *= air() * (0.14 + 0.98 * uRoom) * (1.06 - 0.20 * page.y) * (1.0 - 0.10 * pow(abs(page.x * 2.0 - 1.0), 3.0));
	// In a very bright room the plastic goes pale, not flat white.
	c = mix(c, 0.66 + 0.34 * (1.0 - exp(-(c - 0.66) / 0.34)), step(0.66, c));
	vec2 size = uRes / uDpr;
	c *= smoothstep(0.7, -0.7, box(px - size * 0.5, size * 0.5, 14.0));
	o = vec4(c, takes);
}`

export const TUBE = `${SHAPES}
uniform sampler2D uLight, uHalo, uGlow, uCase;
uniform vec2 uPicture;   // the picture's size in CSS pixels
uniform vec3 uPhosphor;  // the coating's colour
uniform float uColor;    // 1 for a colour tube
uniform float uTime, uMotion;
uniform float uBright, uBloom, uLines;
uniform float uMirror;   // how strongly the glass reflects
uniform vec4 uFaults;    // snow, jitter, flicker, roll
uniform float uLit;      // how far black is from black
uniform vec3 uRaster;    // how open the picture is across and down, and its flash, while warming up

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

/** Which way you look, by way of the glass, from your chair: feet, x to the right, y down, z toward you. */
vec3 off(vec2 q, out vec2 from) {
	from = q * vec2(0.46 * clamp(uGlass.z / uGlass.w, 0.5, 1.7), 0.46);
	vec3 n = normalize(vec3(from * 0.78, 1.0));
	return reflect(normalize(vec3(from, 0.0) - vec3(0.0, -0.12, 2.1)), n);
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
	if (uScene < 2.5) { // a window with its blinds half open, on the wall behind you
		vec2 from;
		vec3 r = off(q, from);
		float t = 6.0 / r.z;
		vec2 w = vec2(from.x + r.x * t - 2.3, -(from.y + r.y * t) - 1.7); // feet, from its middle
		vec2 size = vec2(2.3, 2.0);
		float pane = smoothstep(0.07, -0.07, box(w, size, 0.02));
		float slat = fract(w.y / 0.25);
		// The sky shows between the slats, and lights the upper side of each.
		float gap = smoothstep(0.40, 0.52, slat) * smoothstep(1.0, 0.90, slat);
		float day = 0.10 + 0.045 * w.y;
		float sash = 1.0 - 0.7 * smoothstep(0.09, 0.05, abs(w.x));
		float tape = smoothstep(0.025, 0.055, abs(abs(w.x) - 1.35));
		vec3 c = (vec3(1.0, 0.86, 0.64) * day * gap * sash + vec3(1.0, 0.78, 0.52) * day * 0.20 * smoothstep(0.0, 0.4, slat)) * (0.35 + 0.65 * tape);
		// The box the blinds draw up into, and what spills on the wall.
		c = mix(c, vec3(0.020, 0.017, 0.013), smoothstep(size.y - 0.20, size.y - 0.14, w.y));
		return c * pane + vec3(1.0, 0.80, 0.55) * 0.012 * exp(-max(box(w, size, 0.02), 0.0) * 1.3);
	}
	if (uScene < 3.5) { // a dropped ceiling: two-foot tiles, and lights of two tiles by one
		vec2 from;
		vec3 r = off(q, from);
		float rise = max(-r.y, 0.004);
		float t = (5.0 + from.y) / rise;
		vec2 p2 = vec2(from.x + r.x * t + 1.1, r.z * t); // feet: across, and away behind you
		float back = 34.0;
		// How many feet one pixel covers: far off, lines melt into the tiles.
		vec2 px = min(vec2(length(dFdx(p2)), length(dFdy(p2))).yy * vec2(0.5, 1.0) + 0.012, vec2(3.0));
		float ceiling = smoothstep(back + px.y, back - px.y, p2.y) * step(0.004, -r.y);
		vec2 bar = abs(fract(p2 * 0.5 + 0.5) - 0.5) * 2.0;
		vec2 line_ = smoothstep(vec2(0.055) + px, vec2(0.02), bar) * smoothstep(1.2, 0.15, px.y);
		// Every second row and pair of tiles has a light.
		vec2 bay = vec2(mod(p2.x + 4.0, 8.0) - 4.0, mod(p2.y - 0.0, 8.0) - 7.0);
		vec2 to = abs(bay) - vec2(2.0, 1.0);
		vec2 in_ = smoothstep(px + 0.05, -px - 0.05, to + 0.05);
		float lens = in_.x * in_.y;
		// Behind the ribbed cover the tubes are brightest along the middle, and stop short of the ends.
		float tubes = 0.50 + 0.50 * exp(-bay.y * bay.y * 2.6) * smoothstep(2.05, 1.45, abs(bay.x));
		float near = exp(-length(max(to, 0.0)) * 0.55);
		float pits = 0.86 + 0.28 * step(0.55, value(p2 * 9.0)) * smoothstep(0.20, 0.03, px.y);
		vec3 tile = vec3(0.92, 0.96, 1.0) * (0.010 + 0.020 * near) * mix(pits, 1.55, max(line_.x, line_.y));
		vec3 c = mix(tile, vec3(0.93, 1.0, 0.98) * tubes * 0.27, lens) * exp(-p2.y * 0.022);
		// The far wall, under it.
		float wall = smoothstep(-0.30, 0.0, -r.y) * 0.010;
		return mix(vec3(1.0, 0.85, 0.7) * wall, c, ceiling);
	}
	// a lamp, up to the right
	vec2 w = p - vec2(0.58, -0.52);
	float shade = smoothstep(0.02, -0.02, max(abs(w.y) - 0.13, abs(w.x) - 0.13 - w.y * 0.55));
	float bulb = exp(-dot(w - vec2(0.0, 0.10), w - vec2(0.0, 0.10)) * 60.0);
	float cone = smoothstep(0.0, 0.5, w.y - 0.10) * smoothstep(0.10, -0.12, abs(w.x) - 0.12 - w.y * 0.75) * exp(-(w.y - 0.13) * 3.2);
	float stem = smoothstep(0.012, 0.0, abs(w.x)) * step(0.13, w.y) * smoothstep(0.62, 0.4, w.y);
	return vec3(1.0, 0.72, 0.38) * (shade * (0.06 + 0.26 * bulb) + exp(-dot(w, w) * 5.0) * 0.045 + cone * 0.03 + stem * 0.05);
}
vec3 glass(vec2 q, float d, vec2 px) {
	vec3 c = picture(q, px);
	// The coating is a grey-green powder when nothing lights it.
	c += vec3(0.052, 0.062, 0.058) * uRoom * (1.0 - 0.45 * dot(q, q) * 0.5);

	// The room in the glass, and a sheen along the top.
	c += reflection(q) * uMirror;
	c += vec3(0.9, 0.95, 1.0) * air() * smoothstep(-0.55, -1.05, q.y + q.x * q.x * 0.14) * 0.075 * uMirror;
	// The thick edge catches light, and the bezel shades the glass just inside it.
	c *= smoothstep(LIP, -16.0, d) * 0.5 + 0.5;
	c += vec3(0.75, 0.85, 0.9) * exp(-abs(d - 1.0) * 0.45) * 0.07 * uRoom * (0.6 - 0.5 * q.y);
	return c;
}

/** The case as it was drawn, and the picture's light on it. */
vec3 shell(vec2 px, vec2 q, float d) {
	vec2 e = vec2(1.0, 0.0);
	vec2 n = normalize(vec2(edge(at(px + e.xy)) - edge(at(px - e.xy)), edge(at(px + e.yx)) - edge(at(px - e.yx))) + 1e-5);
	vec4 body = texelFetch(uCase, ivec2(gl_FragCoord.xy), 0);
	float slope = d - LIP;
	// The slope mirrors the picture about the edge of the glass; the face only catches its glow.
	vec3 spill = lit(texture(uHalo, tex(at(px - n * (d * 2.0 + 10.0)))).rgb) * 0.55 + lit(texture(uGlow, tex(at(px - n * (d + 34.0)))).rgb) * 1.5;
	spill *= uBright * uRaster.x * uRaster.y * body.a;
	float face = smoothstep(BEZEL - 3.0, BEZEL + 2.0, slope);
	return body.rgb + spill * mix(exp(-slope * 0.075) * 0.55, exp(-(slope - BEZEL) * 0.040) * 0.11, face);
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
