/** The little of WebGL2 the tube needs: programs, targets and full-window passes. */
import { BLUR, PHOSPHOR, TUBE, VERTEX } from './shaders'

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }
type Values = Record<string, number | number[] | WebGLTexture>
type Program = { program: WebGLProgram; at: Map<string, { where: WebGLUniformLocation; type: number }> }

export type Look = {
	dpr: number
	glass: number[]
	picture: { w: number; h: number }
	bow: number[]
	phosphor: number[]
	color: boolean
	bright: number
	bloom: number
	room: number
	lines: number
	time: number
	motion: number
	/** Snow, jitter, flicker and roll. */
	faults: number[]
	lit: number
	scene: number
	raster: number[]
	/** How much of the last frame's light is still there in this one. */
	keep: number
}

export class Tube {
	#gl: WebGL2RenderingContext
	#passes!: { phosphor: Program; blur: Program; tube: Program }
	#beam!: WebGLTexture
	#light: Target[] = []
	#halo: Target[] = []
	#glow: Target[] = []
	#size = ''
	#deep = false

	/** Throws when the browser has no WebGL2. */
	constructor(readonly canvas: HTMLCanvasElement) {
		const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
		if (!gl) throw new Error('This browser has no WebGL2.')
		this.#gl = gl
		this.#make()
	}

	/** Makes everything again, after the browser took the context away and gave it back. */
	restore() {
		this.#size = ''
		this.#light = this.#halo = this.#glow = []
		this.#make()
	}

	#make() {
		const gl = this.#gl
		this.#deep = !!gl.getExtension('EXT_color_buffer_float') && !!gl.getExtension('OES_texture_float_linear')
		this.#passes = { phosphor: this.#program(PHOSPHOR), blur: this.#program(BLUR), tube: this.#program(TUBE) }
		this.#beam = this.#texture()
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
		gl.bindVertexArray(gl.createVertexArray())
	}

	#program(fragment: string): Program {
		const gl = this.#gl
		const program = gl.createProgram()!
		for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
			const shader = gl.createShader(type)!
			gl.shaderSource(shader, source)
			gl.compileShader(shader)
			gl.attachShader(program, shader)
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'A shader didn’t compile.')
		}
		gl.linkProgram(program)
		const at: Program['at'] = new Map()
		const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0
		for (let i = 0; i < count; i++) {
			const info = gl.getActiveUniform(program, i)!
			at.set(info.name, { where: gl.getUniformLocation(program, info.name)!, type: info.type })
		}
		return { program, at }
	}

	#texture() {
		const gl = this.#gl
		const tex = gl.createTexture()!
		gl.bindTexture(gl.TEXTURE_2D, tex)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
		return tex
	}

	#target(w: number, h: number): Target {
		const gl = this.#gl
		const tex = this.#texture()
		if (this.#deep) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
		else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
		const fbo = gl.createFramebuffer()!
		gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
		gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
		gl.clearColor(0, 0, 0, 1)
		gl.clear(gl.COLOR_BUFFER_BIT)
		return { tex, fbo, w, h }
	}

	#fit(w: number, h: number) {
		if (this.#size === `${w}x${h}`) return
		this.#size = `${w}x${h}`
		const gl = this.#gl
		for (const t of [...this.#light, ...this.#halo, ...this.#glow]) {
			gl.deleteTexture(t.tex)
			gl.deleteFramebuffer(t.fbo)
		}
		const pair = (by: number) => [0, 1].map(() => this.#target(Math.max(1, Math.round(w / by)), Math.max(1, Math.round(h / by))))
		this.#light = pair(1)
		this.#halo = pair(3)
		this.#glow = pair(14)
	}

	/** Takes a new picture. */
	upload(picture: HTMLCanvasElement) {
		const gl = this.#gl
		gl.bindTexture(gl.TEXTURE_2D, this.#beam)
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
		this.#fit(picture.width, picture.height)
	}

	#pass({ program, at }: Program, to: Target | null, values: Values) {
		const gl = this.#gl
		gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fbo ?? null)
		gl.viewport(0, 0, to?.w ?? this.canvas.width, to?.h ?? this.canvas.height)
		gl.useProgram(program)
		let unit = 0
		for (const [name, value] of Object.entries(values)) {
			const found = at.get(name)
			if (!found) continue
			if (found.type === gl.SAMPLER_2D) {
				gl.activeTexture(gl.TEXTURE0 + unit)
				gl.bindTexture(gl.TEXTURE_2D, value as WebGLTexture)
				gl.uniform1i(found.where, unit++)
			} else if (typeof value === 'number') gl.uniform1f(found.where, value)
			else gl[`uniform${(value as number[]).length as 2 | 3 | 4}fv`](found.where, value as number[])
		}
		gl.activeTexture(gl.TEXTURE0)
		gl.drawArrays(gl.TRIANGLES, 0, 3)
	}

	#blur(from: Target, pair: Target[]) {
		const [a, b] = pair
		this.#pass(this.#passes.blur, b, { uFrom: from.tex, uStep: [1 / a.w, 0] })
		this.#pass(this.#passes.blur, a, { uFrom: b.tex, uStep: [0, 1 / a.h] })
	}

	draw(look: Look) {
		if (!this.#light.length || this.#gl.isContextLost()) return
		const [last, next] = this.#light
		this.#pass(this.#passes.phosphor, next, { uBeam: this.#beam, uLast: last.tex, uKeep: look.keep })
		this.#light = [next, last]
		this.#blur(next, this.#halo)
		this.#blur(this.#halo[0], this.#glow)
		this.#blur(this.#glow[0], this.#glow)
		this.#pass(this.#passes.tube, null, {
			uLight: next.tex,
			uHalo: this.#halo[0].tex,
			uGlow: this.#glow[0].tex,
			uRes: [this.canvas.width, this.canvas.height],
			uDpr: look.dpr,
			uGlass: look.glass,
			uPicture: [look.picture.w, look.picture.h],
			uBow: look.bow,
			uPhosphor: look.phosphor,
			uColor: look.color ? 1 : 0,
			uTime: look.time,
			uMotion: look.motion,
			uBright: look.bright,
			uBloom: look.bloom,
			uRoom: look.room,
			uLines: look.lines,
			uFaults: look.faults,
			uLit: look.lit,
			uScene: look.scene,
			uRaster: look.raster,
		})
	}
}
